"""Contract for first-party metrics coverage under HUB-091 rev2.

Rules enforced:
- Compatible public landing pages (including stay/index.html and the 6 claude-cert pages)
  load the shared first-party collector (/assets/js/main.js).
- ai-shiritori/index.html promises zero network communication ("マイクも通信も使いません。")
  and MUST remain free of any analytics beacon or main.js include (excluded, not 0 PV).
- futurecast/* (10 pages) enforce strict meta CSP (default-src 'self' without connect-src)
  and are kept isolated without weakening their existing CSP in HUB-091.
- contact/index.html preserves its strict existing meta CSP without weakening.
- Redirect stubs (e.g. ccao-f/index.html) and noindex pages are excluded from instrumentation.
"""
from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED_PARTS = {
    ".git",
    ".github",
    ".futurecast-private-local",
    "_partials",
    "_templates",
    "feedback-gas",
    "node_modules",
    "tests",
}

NO_NETWORK_PROMISE_PAGES = {
    "ai-shiritori/index.html",
    # Admission plans can reveal a child's educational plans. Keep this route local-only.
    "tools/admission-planner-v2/index.html",
}

STRICT_CSP_ISOLATED_PREFIXES = (
    "futurecast/",
)

NEWLY_INSTRUMENTED_091_PAGES = [
    "stay/index.html",
    "claude-cert/index.html",
    "claude-cert/ccao-f/index.html",
    "claude-cert/ccdv-f/index.html",
    "claude-cert/ccdv-p/index.html",
    "claude-cert/ccar-f/index.html",
    "claude-cert/ccar-p/index.html",
]


class AnalyticsCoverageTest(unittest.TestCase):
    def test_compatible_public_pages_include_first_party_metrics(self):
        missing = []

        for path in sorted(ROOT.rglob("index.html")):
            rel = path.relative_to(ROOT)
            if any(part in EXCLUDED_PARTS for part in rel.parts):
                continue
            rel_posix = rel.as_posix()
            html = path.read_text(encoding="utf-8")

            if re.search(r'<meta\s+http-equiv=["\']refresh["\']', html, re.I):
                continue
            if re.search(r'<meta\s+name=["\']robots["\'][^>]*noindex', html, re.I):
                continue
            if rel_posix in NO_NETWORK_PROMISE_PAGES:
                continue
            if rel_posix.startswith(STRICT_CSP_ISOLATED_PREFIXES):
                continue
            if re.search(r'<body\b[^>]*\bns-static\b', html, re.I):
                self.assertNotIn("<script", html.lower(), f"{rel_posix} is ns-static and must stay JS-free")
                continue

            if "/assets/js/main.js" not in html and "assets/js/main.js" not in html:
                missing.append(rel_posix)

        self.assertEqual(missing, [], f"Compatible public pages missing /assets/js/main.js: {missing}")

    def test_091_newly_instrumented_seven_pages_have_main_js_and_no_conflicting_csp(self):
        self.assertEqual(len(NEWLY_INSTRUMENTED_091_PAGES), 7)
        for rel in NEWLY_INSTRUMENTED_091_PAGES:
            html = (ROOT / rel).read_text(encoding="utf-8")
            self.assertIn("/assets/js/main.js?v=20261025a", html, f"{rel} missing main.js")
            self.assertNotIn("Content-Security-Policy", html, f"{rel} unexpected meta CSP")

    def test_ai_shiritori_keeps_zero_network_promise(self):
        html = (ROOT / "ai-shiritori/index.html").read_text(encoding="utf-8")
        self.assertNotIn("assets/js/main.js", html)
        self.assertNotIn("naojun-metrics.pages.dev", html)
        self.assertIn("マイクも通信も使いません", html)

    def test_admission_planner_retains_local_only_inputs(self):
        directory = ROOT / "tools/admission-planner-v2"
        html = (directory / "index.html").read_text(encoding="utf-8")
        script = "\n".join((directory / name).read_text(encoding="utf-8") for name in ("app.mjs", "app-hourly.mjs", "planner-hourly.mjs", "hourly.mjs", "hourly-view.mjs", "app-ampm.mjs", "planner-ampm.mjs", "hourly-view-ampm.mjs", "app-expanded.mjs", "planner-expanded.mjs", "app-growth.mjs", "app-growth2.mjs", "app-growth3.mjs", "planner-growth3.mjs", "hourly-growth2.mjs", "hourly-growth3.mjs", "planner-growth.mjs", "app-growth4.mjs", "planner-growth4.mjs", "hourly-growth4.mjs", "app-growth5.mjs", "flow-growth5.mjs", "readings-growth5.mjs", "app-growth6.mjs", "app-growth8-integrated.mjs", "app-growth9-chart-detail.mjs", "app-growth10-guidance.mjs", "app-growth11-mobile.mjs", "date-overview-growth11.mjs", "planner-growth5.mjs", "continuous-hourly-growth8.mjs", "continuous-view-growth8.mjs", "continuous-hourly-growth9-precision.mjs", "continuous-view-growth9-precision.mjs", "hourly-view-strategy-growth2.mjs", "continuous-hourly-growth7.mjs", "continuous-view-growth7.mjs", "slot-reference-growth7.mjs", "strategy-growth6.mjs", "hourly-view-strategy.mjs"))
        self.assertNotIn("assets/js/main.js", html)
        self.assertNotIn("naojun-metrics.pages.dev", html + script)
        self.assertNotIn("sendBeacon", script)
        self.assertIn("選択内容は端末内保存・共有は任意", html)
        self.assertIn("本人の成績・出願状況・通過確認・手入力は含まれません", html)
        self.assertIn("localStorage", script)

    def test_admission_planner_old_cache_asset_bytes_and_new_names(self):
        import hashlib
        directory = ROOT / "tools/admission-planner-v2"
        old = {
            "app.mjs": "b7c3c73e3e9bda55b24ecf04c9e941e0b681a37311dc58134b31f5b74b2b2785",
            "planner.mjs": "1781110f0539944f13840d1624b6ad13c9cb9a7e0fba0e80fad4868a3c32cd23",
            "planner.css": "f1d3d696f5cc80a1af69fc7ec69fdcaa006f3ebfcd307f44f7a212bf6a3bc6fa",
            "app-hourly.mjs": "189c1b8b878f5ad39aa6e61e1407f9371a0c30ca331f6ef65fd1b15f17dd2d64",
            "planner-hourly.mjs": "7b6a7eb76835842bed0c6995d1b67c1c8436f85e7e8502c0538a34cd5690818d",
            "planner-hourly.css": "8ea75631eaff57038c5c4e3c1082766c446a9257d1298ba7e7339132d682de41",
            "hourly.mjs": "84c8144574da05fae9dc4fbed4fe55f91832a44acb1384c36c803714239eeba6",
            "hourly-view.mjs": "cc4ca4ef3ed252fa3fc0325a9f49ba3f0692d01185e781bfd764e45664a31b90",
            "app-ampm.mjs": "234aa01d5b7586dba47a9b4b6baf95d36a4a29692820e37c17ccd054d42f46d2",
            "planner-ampm.mjs": "399dfd0b87560e5ba3bed22e856d7e363e70bafb0d2c2b6003b68ea5580c7970",
            "hourly-view-ampm.mjs": "9a3ff17a6c605760025aae014d9a4aff364c8027eb47bcd810aabea20a81b959",
            "planner-ampm.css": "98e49b37250767d3dea66d3b5a6067102985c0b7222eb2d281f10960119108c2",
            "catalog.json": "66fe5c99cf03d3ab2ad74c6af24d5800d68dd884c730f409bb8b316d798046fd",
            "catalog-expanded.json": "f7dea57ec6c63e776418c96ddec3e591afde6a62aa8e75f63eb5bd9c6e7f1521",
            "app-expanded.mjs": "d51efe830f0e0fa75c1c978d016e0cd505bdbc1a522b253a1595100a52ef2bb8",
            "app-growth.mjs": "a9211b4f6d7b4e830ba68f3dd29ac2b9d0a11a71970126ec065bcde31f4cc840",
            "catalog-growth.json": "b400a59db3d8d919298caadb7787da1563e343c98c2ee4b448407bbc526a53cd",
            "planner-growth.css": "f90bb5568abb01ac0c2e50613f798c1ecf3b0528b8637495b16f70f82a3b2595",
            "planner-growth.mjs": "e637a85767ab70dd2293cfa14ea728b23c7a5caddb98ca30420395571cd7273a",
            "app-growth2.mjs": "5226b30272ec470fe2e2935bff52dbaf9820cfee8dda99d00647f83922f1d533",
            "catalog-growth2.json": "453706d73a3e68a43ce55ac832963bfec2d5c8b9f366c0abea16b10ef2442613",
            "hourly-growth2.mjs": "82dba99ec7ed68e6d0bbee248e87510ffc4876d133b1bb1ee471425707cbc386",
            "planner-expanded.mjs": "43874bb0e31790e040df0f780f89f73bc948dd201f89109647b9d160b59acc24",
            "app-growth8-integrated.mjs": "9df103dcd87aa832e6576eec84c3895f800d83252692fa18085f1dee159f30cd",
            "app-growth9-chart-detail.mjs": "282f33dd2550ebc61a715e21e9229d7beae219ce3d38ffea1a80edf6195fc70d",
            "planner-growth4.mjs": "3222d1a78ed26228b933f31b3f8b90f51544b4b5a9c1af32ce2ed64450b23bea",
            "continuous-view-growth7.mjs": "40241eea1c3db7ae34962df455d952a7289b4a40e276a1f594cd8ea06c5723ff",
            "continuous-hourly-growth7.mjs": "2ce744593a071cca03f3dab3b631db367a4cacfe2e94936bef99de6c8bc1bf05",
            "continuous-hourly-growth8.mjs": "87b5e2ba8833a30756a99be73d5c44041505206e7b4647cd8caa1e0fa6d017b4",
            "continuous-view-growth8.mjs": "b0c6403fcec58be5500e02785913e0c1977387dba065f6ca39d2f7db2594a14f",
            "hourly-view-strategy.mjs": "9fbcaea4e91c27376783814b618f2c50e4da424bbfd13d1bf38093e611186b72",
            "planner-continuous.css": "829f222a45ea539f292bae750c6a66e614ddf82853d450c23b55aa2e7f2b50bc",
            "slot-reference-growth7.mjs": "91fe2227a7e3ba9a22068507d47e57a4eb7dd831dcd3ae62036224100b1cc8ec",
            "slot-reference-index-growth7.json": "f7c2d3c6d2f56e0f2213b66ce7c2a1703257d00e610c69abb59a6d7592845ecc",
            "app-growth10-guidance.mjs": "48d83b4a57dc4e5a2cb39c8cf5b14cb08c497164147c70c248b03f53a94f5366",
            "app-growth6.mjs": "4f07cd1b0d248c9cc436c69420e612ef7d2caac572be53a1f125b7c38abef5e7",
            "app-growth5.mjs": "47184d5a211a2dfd2a652bd0a9525cf3b4e255d460c1755bcebdefbe2c13a66f",
            "flow-growth5.mjs": "9832e4397c28d33c79d3e405183ef1d3780b3c6737c6ac04b5f2fafc97c54f99",
            "readings-growth5.mjs": "0deb51ec78392f20b175bfc31695dc802c078125411a375fb8ce008bf00d3855",
        }
        for filename, expected in old.items():
            self.assertEqual(hashlib.sha256((directory / filename).read_bytes()).hexdigest(), expected)
        html = (directory / "index.html").read_text(encoding="utf-8")
        self.assertIn("./app-growth11-mobile.mjs?v=15", html)
        self.assertIn("./planner-mobile-growth11.css?v=", html)
        self.assertNotIn("./app-growth10-guidance.mjs?v=", html)
        self.assertNotIn("./app-growth9-chart-detail.mjs?v=", html)
        self.assertIn("./planner-growth5.mjs?v=14", (directory / "app-growth11-mobile.mjs").read_text(encoding="utf-8"))
        current = (directory / "app-growth11-mobile.mjs").read_text(encoding="utf-8")
        self.assertIn("./date-overview-growth11.mjs?v=15", current)
        for module in ("continuous-hourly-growth9-precision.mjs", "continuous-view-growth9-precision.mjs", "hourly-view-strategy-growth2.mjs"):
            self.assertIn("./" + module + "?v=14", current)
        self.assertIn("./continuous-hourly-growth9-precision.mjs?v=14", (directory / "continuous-view-growth9-precision.mjs").read_text(encoding="utf-8"))
        self.assertIn("./planner-growth4.mjs?v=8", (directory / "app-growth9-chart-detail.mjs").read_text(encoding="utf-8"))
        self.assertIn("./planner-strategy.css?v=", html)
        self.assertNotIn("./app-ampm.mjs?v=", html)
        self.assertIn("./planner-growth.mjs?v=5", (directory / "app-growth.mjs").read_text(encoding="utf-8"))
        self.assertIn("./planner-expanded.mjs?v=4", (directory / "app-expanded.mjs").read_text(encoding="utf-8"))
        self.assertNotIn("./app-hourly.mjs?v=", html)
        self.assertIn("./planner-ampm.css?v=", html)
        self.assertIn("./planner-ampm.mjs?v=3", (directory / "app-ampm.mjs").read_text(encoding="utf-8"))
        self.assertIn("./planner-hourly.css?v=", html)
        self.assertNotIn("./app.mjs?v=", html)
        self.assertIn("./planner-hourly.mjs?v=2", (directory / "app-hourly.mjs").read_text(encoding="utf-8"))

    def test_futurecast_and_contact_preserve_strict_meta_csp(self):
        for path in sorted((ROOT / "futurecast").rglob("index.html")):
            html = path.read_text(encoding="utf-8")
            self.assertNotIn("assets/js/main.js", html, f"{path} must stay isolated from 091")
            self.assertNotIn("naojun-metrics.pages.dev", html, f"{path} CSP must not be weakened in 091")
            self.assertIn("default-src 'self'", html, f"{path} missing strict default-src 'self' CSP")

        contact = (ROOT / "contact/index.html").read_text(encoding="utf-8")
        self.assertNotIn("naojun-metrics.pages.dev", contact, "contact CSP must not be weakened in 091")
        self.assertIn("form-action https://formsubmit.co", contact)

    def test_main_js_preserves_privacy_and_opt_out_guards(self):
        script = (ROOT / "assets" / "js" / "main.js").read_text(encoding="utf-8")
        for guard in (
            "navigator.webdriver",
            "navigator.doNotTrack",
            "navigator.globalPrivacyControl",
            "naojun-analytics-off",
            "utm_source",
            "qa",
            "internal_test",
            "https://naojun-metrics.pages.dev/v",
            "https://naojun-metrics.pages.dev/e",
        ):
            self.assertIn(guard, script)


if __name__ == "__main__":
    unittest.main()
