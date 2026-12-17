"""Offline fixtures. Run python3 tools/test_check_public_seo.py."""
import unittest
from unittest.mock import patch

import check_public_seo as seo


class ReleaseCheck(unittest.TestCase):
    def setUp(self):
        self.home = seo.ORIGIN + "/"
        self.en = self.home + "en/"
        pairs = (f'<link rel="alternate" hreflang="zh-CN" href="{self.home}"/>'
                 f'<link rel="alternate" hreflang="en" href="{self.en}"/>')
        self.xml = (f'<urlset><url><loc>{self.home}</loc>{pairs}</url>'
                    f'<url><loc>{self.en}</loc>{pairs}</url></urlset>').encode()
        self.page = (f'<head><title>Fixture</title><link rel="canonical" href="{self.home}">'
                     f'{pairs}<meta name="description" content="Sample"></head>').encode()
        self.peers = seo.sitemap(self.xml)[self.home]

    def test_incomplete_translation(self):
        with self.assertRaises(ValueError):
            seo.sitemap(self.xml.replace(b'hreflang="en"', b'hreflang="zh-CN"', 1))

    def test_visible_page_with_invalid_metadata(self):
        for body, headers in [
            (self.page.replace(b'canonical', b'other'), ''),
            (self.page.replace(b'hreflang="en"', b'hreflang="fr"'), ''),
            (self.page, 'X-Robots-Tag: googlebot: noindex'),
            (self.page.replace(b'</head>', b'<meta name="robots" content="none"></head>'), ''),
        ]:
            with self.assertRaises(ValueError):
                seo.inspect('/', self.peers, body, headers)

    @patch.object(seo.time, 'sleep')
    @patch.object(seo, 'fetch')
    def test_comparison_and_early_stop(self, fetch, sleep):
        fetch.side_effect = [(self.xml, '', 1), (self.page, '', 1)]
        previous = seo.check(['/'])
        fetch.side_effect = [(self.xml, '', 2), (self.page, '', 2)]
        seo.check(['/'], previous)
        fetch.side_effect = [(self.xml, '', 1), (self.page.replace(b'Sample', b'Edited'), '', 1)]
        with self.assertRaisesRegex(ValueError, 'description'):
            seo.check(['/'], previous)
        fetch.reset_mock()
        fetch.side_effect = [(self.xml, '', 1), ValueError('HTTP 500')]
        with self.assertRaisesRegex(ValueError, 'HTTP 500'):
            seo.check(['/', '/en/'])
        self.assertEqual(fetch.call_count, 2)

    def test_fetch_rejects_non_200(self):
        with patch.object(seo.subprocess, 'check_output', return_value='500 0.1'):
            with self.assertRaisesRegex(ValueError, 'HTTP 500'):
                seo.fetch('/')

    def test_invalid_paths(self):
        for path in ('https://example.test', '//example.test', '/?s=test', '/#test', '/../'):
            with self.assertRaises(ValueError):
                seo.public_path(path)


if __name__ == '__main__':
    unittest.main()
