<?php
/*
Plugin Name: LuxurEat Yoast Chinese Word Segmentation
Description: Supplies word-separated Chinese text to Yoast's documented analysis API without changing saved content, frontend HTML, assessments or scores.
Version: 1.2
*/
defined('ABSPATH') || exit;
add_action('admin_footer', function () {
    $screen = get_current_screen();
    if (!$screen || $screen->base !== 'post' || get_post_meta(get_the_ID(), '_luxureat_lang', true) !== 'zh') return;
    ?>
    <script>
    (() => {
        if (!Intl.Segmenter) return;
        const segmenter = new Intl.Segmenter('zh-CN', {granularity:'word'});
        const separate = text => {
            if (!/[\u3400-\u9fff]/u.test(text)) return text;
            const focus = window.wp?.data?.select('yoast-seo/editor')?.getFocusKeyphrase() || '';
            // Treat the author's keyphrase as a dictionary entry, retaining its original spelling.
            // Yoast's fallback tokenizer accepts ! without requiring a capitalized next sentence.
            return (focus ? text.split(focus) : [text]).map(part => [...segmenter.segment(part)].map(word=>word.segment).join(' ')).join(' '+focus+' ').replace(/[。！？]/gu, '!');
        };
        const content = value => {
            const document = new DOMParser().parseFromString(value, 'text/html');
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            const nodes=[];
            while(walker.nextNode()) nodes.push(walker.currentNode);
            nodes.forEach(node=>{if(!node.parentElement.closest('script,style')) node.textContent=separate(node.textContent);});
            return document.body.innerHTML;
        };
        const metadata = text => {
            const focus=window.wp?.data?.select('yoast-seo/editor')?.getFocusKeyphrase() || '';
            return focus ? text.split(focus).join(' '+focus+' ').trim() : text;
        };
        const register = () => {
            if (!window.YoastSEO?.app || window.luxYoastChineseRegistered) return;
            window.luxYoastChineseRegistered=true;
            YoastSEO.app.registerPlugin('luxureatChineseSegmentation',{status:'ready'});
            YoastSEO.app.registerModification('content',content,'luxureatChineseSegmentation',20);
            YoastSEO.app.registerModification('data_meta_desc',metadata,'luxureatChineseSegmentation',20);
            YoastSEO.app.registerModification('title',metadata,'luxureatChineseSegmentation',20);
            YoastSEO.app.refresh();
        };
        if (window.YoastSEO?.app) register();
        else if(window.jQuery) jQuery(window).on('YoastSEO:ready',register);
    })();
    </script>
    <?php
});
