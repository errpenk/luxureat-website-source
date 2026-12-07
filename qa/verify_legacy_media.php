<?php
define('ABSPATH',__DIR__);
function add_action(...$args){}
function get_posts($args){if($args['post_type']!=='attachment'||$args['post_status']!=='inherit')throw new RuntimeException('Invalid native media query');return[(object)['ID'=>12],(object)['ID'=>13]];}
function get_post_meta($id,$key,$single){return$id===12?['media/public-photo.webp','media/public-photo-720.webp']:['documents/luxureat-brochure.pdf'];}
function wp_get_original_image_url($id){return$id===12?'https://example.test/wp-content/uploads/original.webp':false;}
function wp_get_attachment_url($id){return'https://example.test/wp-content/uploads/document.pdf';}
function luxureat_origin_upload_images($url){return$url;}
require __DIR__.'/../scripts/templates/legacy-media.php';
function check($ok,$message){if(!$ok)throw new RuntimeException($message);}
check(luxureat_legacy_media_url('media/public-photo.webp')==='https://example.test/wp-content/uploads/original.webp','Original aliases use current registered originals.');
check(luxureat_legacy_media_url('media/public-photo-720.webp')===luxureat_legacy_media_url('media/public-photo.webp'),'Registered derivative aliases resolve to their original family.');
check(luxureat_legacy_media_url('documents/luxureat-brochure.pdf')==='https://example.test/wp-content/uploads/document.pdf','Document aliases use native files.');
foreach(['media/missing.webp','media/../private.webp','https://outside.test/photo.webp','data:private']as$p)check(luxureat_legacy_media_url($p)==='','Unknown and malformed aliases have no theme or external fallback.');
echo"PASS exact native original/document aliases, registered variant families and rejection of unknown, external and traversal paths.\n";
