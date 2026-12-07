import json,subprocess
from pathlib import Path
checks=json.loads(Path('qa/native-checks.json').read_text())
failed=[]
for tool,names in [('php',checks['php']),('node',checks['node'])]:
 for name in names:
  path='qa/'+name+('.php'if tool=='php'else'.cjs')
  result=subprocess.run([tool,path],capture_output=True,text=True)
  if result.returncode:failed.append(path);print('FAIL',path);print((result.stdout+result.stderr)[-2600:])
  else:print('PASS',path)
if failed:raise SystemExit(str(len(failed))+' native checks failed')
