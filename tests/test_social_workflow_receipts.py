"""Run the existing workflow shell fragments with fake Python only."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import textwrap
import unittest
ROOT=Path(__file__).resolve().parents[1]
WORKFLOW=(ROOT/'.github/workflows/discovery-pulse.yml').read_text()

def step_script(name):
    section=WORKFLOW.split('      - name: '+name+'\n',1)[1].split('\n      - name:',1)[0]
    return textwrap.dedent(section.split('        run: |\n',1)[1])

class WorkflowReceiptTests(unittest.TestCase):
    def run_case(self,lane,code,write=False):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);bin=root/'bin';bin.mkdir();receipt=root/'actual'/'receipt.json';receipt.parent.mkdir()
            fake=bin/'python'
            fake.write_text("""#!/bin/sh
case "$1" in
  scripts/build_discovery.py) exit 0 ;;
  scripts/social_publish.py|scripts/notify_discovery.py)
    if [ "$WRITE" = 1 ]; then printf '{"status":"delivery_pending","source":"actual-fixture-process"}\\n' > "$OUTPUT"; fi
    exit "$CODE" ;;
esac
exit 99
""")
            fake.chmod(0o755)
            env={'PATH':str(bin)+':/usr/bin:/bin','CODE':str(code),'WRITE':'1' if write else '0','OUTPUT':str(receipt),'NAOJUN_SOCIAL_RECEIPT':str(receipt),'NAOJUN_DISCOVERY_RECEIPT':str(receipt)}
            script=step_script('Deliver and reconcile one pending owned item' if lane=='social' else 'Notify only verified differential IndexNow and WebSub targets')
            process=subprocess.run(['/bin/bash','-c',script],env=env,capture_output=True,text=True)
            return process.returncode,json.loads(receipt.read_text())
    def test_actual_missing_receipt_is_failure_not_fixture_success(self):
        for lane in ('social','discovery'):
            for code in (0,7):
                with self.subTest(lane=lane,code=code):
                    exit_code,body=self.run_case(lane,code)
                    self.assertEqual(exit_code,code or 1)
                    self.assertEqual(body['status'],'receipt_missing')
                    self.assertEqual(body['exit_code'],code)
    def test_actual_failure_receipt_is_preserved(self):
        for lane in ('social','discovery'):
            with self.subTest(lane=lane):
                code,body=self.run_case(lane,7,True)
                self.assertEqual(code,7)
                self.assertEqual(body,{'status':'delivery_pending','source':'actual-fixture-process'})
    def test_manual_discovery_recovery_cannot_send_social_or_profile(self):
        self.assertIn("NAOJUN_DISCOVERY_RECOVERY: ${{ inputs.discovery_recovery || '' }}",WORKFLOW)
        self.assertIn("(inputs.discovery_recovery == '' && inputs.publish_latest_bluesky)",WORKFLOW)
        self.assertIn("inputs.discovery_recovery == '' && inputs.update_bluesky_profile",WORKFLOW)
        self.assertIn("inputs.discovery_recovery == '' && inputs.refresh_bluesky_handle",WORKFLOW)
    def test_unsynchronized_metadata_receipt_is_not_green(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);fake=root/'python';fake.write_text('#!/bin/sh\nexit 1\n');fake.chmod(0o755)
            receipt=root/'out'/'receipt.json';output=root/'output'
            proc=subprocess.run(['/bin/bash','-c',step_script('Verify generated assets without changing main')],env={'PATH':str(root)+':/usr/bin:/bin','NAOJUN_DISCOVERY_RECEIPT':str(receipt),'GITHUB_OUTPUT':str(output)},capture_output=True,text=True)
            self.assertEqual(proc.returncode,1);body=json.loads(receipt.read_text());self.assertTrue(body['attention_required']);self.assertFalse(body['delivery_complete'])
    def test_no_fixture_receipt_alias_or_new_cron_write_scope(self):
        self.assertIn("NAOJUN_SOCIAL_RECEIPT: ${{ runner.temp }}/naojun-social-fixture.json",WORKFLOW)
        self.assertEqual(re.findall(r"cron: '([^']+)'",WORKFLOW),['15 0 * * *','23 * * * *'])
        self.assertNotIn('git push',WORKFLOW)
        self.assertNotIn('      - \'scripts/**\'',WORKFLOW)
        self.assertEqual(WORKFLOW.count('contents: write'),1)
        self.assertIn('group: naojun-discovery-checkpoint',WORKFLOW)

    def test_gate_token_is_read_only_evidence_access_on_the_two_delivery_steps(self):
        self.assertEqual(WORKFLOW.count('GITHUB_TOKEN: ${{ github.token }}'),2)
        self.assertEqual(WORKFLOW.count('      deployments: read\n      actions: read\n'),2)
        self.assertNotIn('deployments: write',WORKFLOW)
        self.assertNotIn('actions: write',WORKFLOW)

if __name__=='__main__':unittest.main()
