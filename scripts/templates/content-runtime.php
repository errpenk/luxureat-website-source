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

function luxureat_blog_editor_fields() {
    return array('eyebrow' => '栏目眉题', 'column' => '栏目', 'archive' => '系列', 'topic' => '专题标识', 'topicLabel' => '专题名称', 'meta' => '辅助说明', 'asideSummary' => '侧栏摘要', 'keyword' => '关键词');
}

add_action('add_meta_boxes_post', function ($post) {
    if (get_post_meta($post->ID, '_luxureat_kind', true) !== 'blog') return;
    add_meta_box('luxureat-blog-presentation', 'LuxurEat 博客展示', function ($post) {
        $data = luxureat_blog_metadata($post);
        wp_nonce_field('luxureat-blog-editor', 'luxureat_blog_nonce');
        echo '<p>标题、摘要、正文和特色图片使用 WordPress 原有编辑栏。以下字段对应现有页面插槽。</p>';
        foreach (luxureat_blog_editor_fields() as $key => $label) {
            echo '<p><label for="lux-blog-' . esc_attr($key) . '">' . esc_html($label) . '</label><br><input class="widefat" id="lux-blog-' . esc_attr($key) . '" name="luxureat_blog[' . esc_attr($key) . ']" value="' . esc_attr($data[$key] ?? '') . '"></p>';
        }
        echo '<p><label for="lux-blog-related">相关阅读来源 ID（同语种，以逗号分隔）</label><br><textarea class="widefat" id="lux-blog-related" name="luxureat_blog[related]">' . esc_textarea(implode(', ', $data['related'] ?? array())) . '</textarea></p>';
        echo '<p><label for="lux-blog-order">排列顺序（数字越小越靠前；相同时按日期）</label><br><input id="lux-blog-order" type="number" name="menu_order" value="' . (int) $post->menu_order . '"></p>';
        echo '<p>语言：' . esc_html(get_post_meta($post->ID, '_luxureat_lang', true)) . '；来源 ID：' . esc_html(get_post_meta($post->ID, '_luxureat_source_id', true)) . '。保留这些关联及现有公开地址。</p>';
    }, 'post', 'normal');
});

function luxureat_blog_editor_data($post, $input) {
    if (!is_array($input)) return new WP_Error('luxureat_blog_fields', 'Invalid blog fields.');
    $data = json_decode(get_post_meta($post->ID, '_luxureat_blog_data', true), true);
    if (!is_array($data)) $data = array();
    foreach (luxureat_blog_editor_fields() as $key => $label) {
        if (!array_key_exists($key, $input)) continue;
        if (!is_string($input[$key])) return new WP_Error('luxureat_blog_fields', 'Invalid blog field.');
        $data[$key] = sanitize_text_field($input[$key]);
    }
    if (array_key_exists('related', $input)) {
        if (!is_string($input['related'])) return new WP_Error('luxureat_blog_fields', 'Invalid related IDs.');
        $ids = preg_split('/[\s,，]+/u', trim($input['related']), -1, PREG_SPLIT_NO_EMPTY);
        $lang = get_post_meta($post->ID, '_luxureat_lang', true);
        foreach ($ids as $id) if (!preg_match('/^' . preg_quote($lang, '/') . '-academy-[a-z0-9-]+$/', $id)) return new WP_Error('luxureat_blog_fields', 'Related IDs must use the same language.');
        $data['related'] = array_values(array_unique($ids));
    }
    return $data;
}

add_action('save_post_post', function ($id, $post) {
    if (get_post_meta($id, '_luxureat_kind', true) !== 'blog' || wp_is_post_revision($id) || wp_is_post_autosave($id) || !current_user_can('edit_post', $id)) return;
    $nonce = $_POST['luxureat_blog_nonce'] ?? '';
    if (!is_string($nonce) || !wp_verify_nonce(wp_unslash($nonce), 'luxureat-blog-editor') || !isset($_POST['luxureat_blog'])) return;
    $data = luxureat_blog_editor_data($post, wp_unslash($_POST['luxureat_blog']));
    if (is_wp_error($data)) {
        add_filter('redirect_post_location', function ($url) { return add_query_arg('luxureat_blog_error', '1', $url); });
        return;
    }
    update_post_meta($id, '_luxureat_blog_data', wp_slash(wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)));
}, 10, 2);

add_action('admin_notices', function () {
    if (($_GET['luxureat_blog_error'] ?? '') === '1') echo '<div class="notice notice-error"><p>博客展示字段未保存：请检查同语种相关阅读来源 ID 和输入内容。原有展示字段已保留。</p></div>';
});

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

function luxureat_gallery_data($language) {
    $result = array();
    foreach (luxureat_cms_posts('gallery') as $post) {
        if ($post->post_status !== 'publish' || $post->post_password !== '' || get_post_meta($post->ID, '_luxureat_lang', true) !== $language) continue;
        $data = json_decode(get_post_meta($post->ID, '_luxureat_gallery_data', true), true);
        if (!is_array($data) || !is_numeric($data['width'] ?? null) || !is_numeric($data['height'] ?? null) || (int) $data['width'] <= 0 || (int) $data['height'] <= 0) continue;
        $data['width'] = (int) $data['width'];
        $data['height'] = (int) $data['height'];
        $media = new WP_HTML_Tag_Processor($post->post_content);
        $video = $media->next_tag('VIDEO');
        if (!$video) {
            $media = new WP_HTML_Tag_Processor($post->post_content);
            if (!$media->next_tag('IMG')) continue;
        }
        $src = $media->get_attribute('src');
        $data['imageAlt'] = $video ? '' : (string) $media->get_attribute('alt');
        $poster = $video ? $media->get_attribute('poster') : '';
        if ($video && !$src && $media->next_tag('SOURCE')) $src = $media->get_attribute('src') ?: $media->get_attribute('data-src');
        if (!is_string($src) || $src === '') continue;
        $data['kind'] = $video ? 'video' : 'photo';
        $data['src'] = esc_url_raw(luxureat_origin_upload_images($src));
        if ($data['src'] === '') continue;
        $data['poster'] = is_string($poster) ? esc_url_raw(luxureat_origin_upload_images($poster)) : '';
        $data['thumbnail'] = luxureat_origin_upload_images(get_the_post_thumbnail_url($post->ID, 'medium_large') ?: ($data['poster'] ?: $data['src']));
        $data['id'] = get_post_meta($post->ID, '_luxureat_source_id', true);
        foreach (array('zh', 'en') as $lang) {
            $translation = luxureat_cms_post($data['id'], $lang, 'gallery');
            $data[$lang] = array('title' => $translation && $translation->post_status === 'publish' && $translation->post_password === '' ? html_entity_decode(get_the_title($translation), ENT_QUOTES | ENT_HTML5, 'UTF-8') : '');
        }
        foreach (array('eventId' => '_luxureat_event_id', 'date' => '_luxureat_date') as $field => $key) {
            $value = get_post_meta($post->ID, $key, true);
            if (is_string($value) && $value !== '') $data[$field] = $value;
        }
        $result[] = $data;
    }
    usort($result, function ($a, $b) {
        $date = strcmp($b['date'] ?? '', $a['date'] ?? '');
        if ($date) return $date;
        if (($a['eventId'] ?? '') === ($b['eventId'] ?? '') && !empty($a['sequence']) && !empty($b['sequence'])) return $a['sequence'] <=> $b['sequence'];
        return strcmp($a['id'], $b['id']);
    });
    return $result;
}

add_action('add_meta_boxes_post', function ($post) {
    if (get_post_meta($post->ID, '_luxureat_kind', true) !== 'gallery') return;
    add_meta_box('luxureat-gallery-presentation', 'LuxurEat 画廊展示', function ($post) {
        $data = json_decode(get_post_meta($post->ID, '_luxureat_gallery_data', true), true) ?: array();
        $lang = get_post_meta($post->ID, '_luxureat_lang', true);
        wp_nonce_field('luxureat-gallery-editor', 'luxureat_gallery_nonce');
        echo '<p>标题使用文章标题，卡片使用特色图片；照片原图、视频和视频封面使用正文中的图片或视频。图片 ALT 保存在各语种正文中。</p>';
        foreach (array('width' => '原有展示宽度', 'height' => '原有展示高度', 'sequence' => '同活动内顺序', 'eventId' => '关联活动来源 ID', 'date' => '拍摄日期（YYYY-MM-DD，可留空）') as $key => $label) {
            echo '<p><label>' . esc_html($label) . '<br><input name="luxureat_gallery[' . esc_attr($key) . ']" value="' . esc_attr($data[$key] ?? '') . '"></label></p>';
        }
        echo '<p><label>地点（本语种）<br><input class="widefat" name="luxureat_gallery[place]" value="' . esc_attr($data['place'][$lang] ?? '') . '"></label></p>';
        if (isset($data['collection'])) foreach (array('galleryTitle' => '合集标题', 'city' => '合集地点', 'subtitle' => '合集说明') as $key => $label) {
            echo '<p><label>' . esc_html($label) . '（本语种）<br><input class="widefat" name="luxureat_gallery[collection][' . esc_attr($key) . ']" value="' . esc_attr($data['collection'][$lang][$key] ?? '') . '"></label></p>';
        }
    }, 'post', 'normal');
});

function luxureat_gallery_editor_data($post, $input) {
    if (!is_array($input)) return new WP_Error('luxureat_gallery_fields', 'Invalid gallery fields.');
    $data = json_decode(get_post_meta($post->ID, '_luxureat_gallery_data', true), true);
    if (!is_array($data)) return new WP_Error('luxureat_gallery_fields', 'Gallery presentation is missing.');
    foreach (array('width', 'height', 'sequence') as $key) {
        if (!isset($input[$key])) continue;
        if (!is_string($input[$key]) || !preg_match('/^\d+$/', $input[$key]) || (int) $input[$key] < ($key === 'sequence' ? 0 : 1)) return new WP_Error('luxureat_gallery_fields', 'Invalid gallery dimensions or sequence.');
        $data[$key] = (int) $input[$key];
    }
    foreach (array('eventId', 'date', 'place') as $key) {
        if (!isset($input[$key])) continue;
        if (!is_string($input[$key])) return new WP_Error('luxureat_gallery_fields', 'Invalid gallery field.');
        $value = sanitize_text_field($input[$key]);
        if ($key === 'eventId' && $value !== '' && !preg_match('/^[a-z0-9-]+$/', $value)) return new WP_Error('luxureat_gallery_fields', 'Invalid event ID.');
        if ($key === 'date' && $value !== '' && (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $date) || !checkdate((int) $date[2], (int) $date[3], (int) $date[1]))) return new WP_Error('luxureat_gallery_fields', 'Invalid gallery date.');
        if ($key === 'place') $data['place'][get_post_meta($post->ID, '_luxureat_lang', true)] = $value;
        else $data[$key] = $value;
    }
    if (isset($input['collection']) && isset($data['collection'])) {
        if (!is_array($input['collection'])) return new WP_Error('luxureat_gallery_fields', 'Invalid collection fields.');
        foreach (array('galleryTitle', 'city', 'subtitle') as $key) if (isset($input['collection'][$key])) {
            if (!is_string($input['collection'][$key])) return new WP_Error('luxureat_gallery_fields', 'Invalid collection field.');
            $data['collection'][get_post_meta($post->ID, '_luxureat_lang', true)][$key] = sanitize_text_field($input['collection'][$key]);
        }
    }
    return $data;
}

add_action('save_post_post', function ($id, $post) {
    if (get_post_meta($id, '_luxureat_kind', true) !== 'gallery' || wp_is_post_revision($id) || wp_is_post_autosave($id) || !current_user_can('edit_post', $id)) return;
    $nonce = $_POST['luxureat_gallery_nonce'] ?? '';
    if (!is_string($nonce) || !wp_verify_nonce(wp_unslash($nonce), 'luxureat-gallery-editor') || !isset($_POST['luxureat_gallery'])) return;
    $data = luxureat_gallery_editor_data($post, wp_unslash($_POST['luxureat_gallery']));
    if (is_wp_error($data)) {
        add_filter('redirect_post_location', function ($url) { return add_query_arg('luxureat_gallery_error', '1', $url); });
        return;
    }
    update_post_meta($id, '_luxureat_gallery_data', wp_slash(wp_json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)));
    foreach (array('eventId' => '_luxureat_event_id', 'date' => '_luxureat_date') as $field => $key) if (array_key_exists($field, $data)) update_post_meta($id, $key, $data[$field]);
}, 10, 2);

add_action('admin_notices', function () {
    if (($_GET['luxureat_gallery_error'] ?? '') === '1') echo '<div class="notice notice-error"><p>画廊展示字段未保存：请检查尺寸、顺序、活动 ID 和日期。原有展示字段已保留。</p></div>';
});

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
