<?php
if (!defined('ABSPATH')) exit;

function luxureat_content_changed($id) {
    $post = get_post($id);
    if (!$post || $post->post_type === 'revision') return;
    if ($post->post_type !== 'attachment' && !get_post_meta($id, '_luxureat_kind', true) && !get_post_meta($id, '_luxureat_migration_route', true)) return;
    static $queued = false;
    if ($queued) return;
    $queued = true;
    // Shared cards, custom routes and search must refresh after the complete editor request.
    add_action('shutdown', function () {
        if (function_exists('wp_cache_clear_cache')) wp_cache_clear_cache();
    });
}
add_action('clean_post_cache', 'luxureat_content_changed');
add_action('before_delete_post', 'luxureat_content_changed');
foreach (array('added_post_meta', 'updated_post_meta', 'deleted_post_meta') as $hook) {
    add_action($hook, function ($meta_id, $id) { luxureat_content_changed($id); }, 10, 2);
}

function luxureat_content_route_available($route) {
    $catalog = luxureat_static_seo_catalog();
    $meta = $catalog[$route] ?? array();
    if (($meta['cms_kind'] ?? '') !== 'blog') return true;
    $post = luxureat_cms_post($meta['cms_source'], $meta['lang'], 'blog');
    return $post && $post->post_status === 'publish' && $post->post_password === '';
}

function luxureat_blog_metadata($post) {
    $data = json_decode(get_post_meta($post->ID, '_luxureat_blog_data', true), true);
    if (!is_array($data)) return array();
    return array_intersect_key($data, array_flip(array('lang', 'slug', 'topic', 'topicLabel', 'artClass', 'eyebrow', 'meta', 'archive', 'asideSummary', 'relatedSlugs', 'related', 'column', 'wideCover', 'keyword', 'sourceOrder')));
}

function luxureat_academy_data($language) {
    $rows = array();
    foreach (luxureat_cms_posts('blog') as $post) {
        if (get_post_meta($post->ID, '_luxureat_lang', true) !== $language) continue;
        $data = luxureat_blog_metadata($post);
        if (empty($data['slug'])) continue;
        $data['title'] = html_entity_decode(get_the_title($post), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $data['intro'] = html_entity_decode(get_the_excerpt($post), ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $data['image'] = luxureat_origin_upload_images(get_the_post_thumbnail_url($post->ID, 'medium_large') ?: '');
        $data['date'] = get_the_date('Y-m-d H:i:s', $post);
        $data['lang'] = $language;
        $rows[] = array('post' => $post, 'data' => $data);
    }
    usort($rows, function ($a, $b) {
        return ((int) $a['post']->menu_order <=> (int) $b['post']->menu_order)
            ?: strcmp($b['data']['date'], $a['data']['date'])
            ?: (($a['data']['sourceOrder'] ?? PHP_INT_MAX) <=> ($b['data']['sourceOrder'] ?? PHP_INT_MAX));
    });
    $articles = array(); $order = array();
    foreach ($rows as $row) {
        $id = get_post_meta($row['post']->ID, '_luxureat_source_id', true);
        $articles[$id] = $row['data'];
        $order[] = $row['data']['slug'];
    }
    return array('ordered' => true, 'order' => $order, 'articles' => (object) $articles);
}

// Fetch one public body on demand; never serve drafts or password-protected posts.
function luxureat_content_body($request) {
    $kind = $request['kind'];
    $lang = $request['lang'];
    $id = $request['source'];
    $post = luxureat_cms_post($id, $lang, $kind);
    if (!$post || $post->post_status !== 'publish' || $post->post_password !== '') {
        return new WP_Error('luxureat_content_missing', 'Content unavailable.', array('status' => 404));
    }
    $content = luxureat_origin_upload_images(apply_filters('the_content', $post->post_content));
    if ($kind === 'recipe') {
        $content = luxureat_cms_recipe_content($content, $id, get_the_post_thumbnail_url($post->ID, 'full'));
    }
    $response = new WP_REST_Response(array_merge($kind === 'blog' ? luxureat_blog_metadata($post) : array(), array(
        'source' => $id,
        'lang' => $lang,
        'kind' => $kind,
        'date' => get_the_date('Y-m-d H:i:s', $post),
        'title' => html_entity_decode(get_the_title($post), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
        'intro' => html_entity_decode(get_the_excerpt($post), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
        'image' => luxureat_origin_upload_images(get_the_post_thumbnail_url($post->ID, 'full') ?: ''),
        'cmsHtml' => $content,
    )));
    // Revalidate after edits, including publication status changes, even for logged-in readers.
    $response->header('Cache-Control', 'no-store');
    return $response;
}

function luxureat_content_search($request) {
    $lang = $request['lang'];
    $items = array();
    foreach (array('blog', 'recipe', 'news', 'product', 'gallery', 'event', 'story') as $kind) {
        foreach (luxureat_cms_posts($kind) as $post) {
            if ($post->post_status !== 'publish' || $post->post_password !== '' || get_post_meta($post->ID, '_luxureat_lang', true) !== $lang) continue;
            $route = get_post_meta($post->ID, '_luxureat_route', true);
            if (!$route && $kind === 'news') $route = ($lang === 'en' ? 'en/' : '') . 'news/' . get_post_meta($post->ID, '_luxureat_source_id', true);
            if (!$route) continue;
            $parts = explode('#', $route, 2);
            $items[] = array(
                'type' => $kind === 'story' ? 'article' : $kind,
                'title' => html_entity_decode(get_the_title($post), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
                'href' => luxureat_static_url(trim($parts[0], '/'), isset($parts[1]) ? '#' . $parts[1] : ''),
                'date' => in_array($kind, array('blog', 'news'), true) ? get_the_date('Y-m-d', $post) : '',
                'sortDate' => in_array($kind, array('blog', 'news'), true) ? get_the_date('Y-m-d H:i:s', $post) : '',
                'text' => html_entity_decode(wp_strip_all_tags($post->post_excerpt . ' ' . preg_replace('~>~', '> ', $post->post_content), true), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            );
        }
    }
    $enabled = get_option('luxureat_migration_enabled', array());
    foreach (luxureat_migration_pages() as $route => $post) {
        if (!in_array($route, $enabled, true) || $post->post_status !== 'publish' || $post->post_password !== '' || (strpos($route, 'en') === 0 ? 'en' : 'zh') !== $lang) continue;
        $title = get_post_meta($post->ID, '_yoast_wpseo_title', true);
        if ($title && function_exists('wpseo_replace_vars')) $title = wpseo_replace_vars($title, $post);
        $items[] = array(
            'type' => 'page',
            'title' => html_entity_decode($title ?: preg_replace('~^(?:中文|English) · ~u', '', get_the_title($post)), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
            'href' => luxureat_static_url($route),
            'date' => '',
            'text' => html_entity_decode(wp_strip_all_tags(preg_replace('~>~', '> ', $post->post_content), true), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
        );
    }
    $response = new WP_REST_Response($items);
    $response->header('Cache-Control', 'no-store');
    return $response;
}

function luxureat_register_content_routes() {
    register_rest_route('luxureat/v1', '/search/(?P<lang>zh|en)', array(
        'methods' => 'GET',
        'callback' => 'luxureat_content_search',
        'permission_callback' => '__return_true',
    ));
    register_rest_route('luxureat/v1', '/content/(?P<kind>blog|recipe|news|product|gallery|event|story)/(?P<lang>zh|en)/(?P<source>[a-z0-9-]+)', array(
        'methods' => 'GET',
        'callback' => 'luxureat_content_body',
        'permission_callback' => '__return_true',
    ));
}
add_action('rest_api_init', 'luxureat_register_content_routes');
