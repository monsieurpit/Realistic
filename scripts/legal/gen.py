# Makes js/legal-docs.js from docs_en.py, docs_fr.py and the license files in vendor/. Run: python3 scripts/legal/gen.py
import os
import json, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from docs_en import EN
from docs_fr import FR
import os
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..') + '/'
assert set(EN) == set(FR), set(EN) ^ set(FR)
for k in EN: assert len(EN[k][1]) == len(FR[k][1]), k
apache = open(R + 'vendor/pdf/pdfjs.LICENSE').read()
oss = [
  {'name': 'three.js', 'version': 'r160', 'license': 'MIT', 'url': 'https://threejs.org', 'text': open(R + 'vendor/three.LICENSE').read()},
  {'name': 'pdf.js', 'version': '3.11.174', 'license': 'Apache-2.0', 'url': 'https://mozilla.github.io/pdf.js/', 'text': apache},
  {'name': 'pdf-lib', 'version': '1.17.1', 'license': 'MIT', 'url': 'https://pdf-lib.js.org', 'text': open(R + 'vendor/pdf/pdf-lib.LICENSE.md').read()},
  {'name': 'PitCode', 'version': '', 'license': 'MIT', 'url': 'https://github.com/monsieurpit/PitCode', 'text': open(R + 'vendor/pitcode.LICENSE').read()},
  {'name': 'xterm.js (with @xterm/addon-fit)', 'version': '6.0.0', 'license': 'MIT', 'url': 'https://xtermjs.org', 'text': open(R + 'vendor/xterm/LICENSE').read()},
  {'name': 'v86', 'version': '0.5.473', 'license': 'BSD-2-Clause', 'url': 'https://github.com/copy/v86', 'text': open(R + 'vendor/v86/LICENSE').read()},
  {'name': 'SeaBIOS and SeaVGABIOS (in v86)', 'version': '', 'license': 'LGPL-3.0', 'url': 'https://www.seabios.org', 'text': 'The PC firmware Linux starts from in PatOS Terminal (vendor/v86/seabios.bin, vgabios.bin), unchanged from the v86 project. Licensed under the GNU Lesser General Public License, version 3: https://www.gnu.org/licenses/lgpl-3.0.html . Source code: https://www.seabios.org/Download'},
  {'name': 'Alpine Linux (Linux in PatOS Terminal)', 'version': '3.21', 'license': 'GPL-2.0 and others', 'url': 'https://alpinelinux.org', 'text': open(R + 'linux/image/SOURCES.txt').read()},
  {'name': 'wllama (llama.cpp for WebAssembly: the local AI of Linux in PatOS Terminal)', 'version': '3.13.0', 'license': 'MIT', 'url': 'https://github.com/ngxson/wllama', 'text': open(R + 'vendor/wllama/LICENSE').read()},
  {'name': 'Firebase JavaScript SDK', 'version': '13.2.0', 'license': 'Apache-2.0', 'url': 'https://github.com/firebase/firebase-js-sdk', 'text': 'Copyright Google LLC. Licensed under the Apache License, Version 2.0 (the full text is with pdf.js above).'},
  {'name': 'Pyodide', 'version': '0.26.4', 'license': 'MPL-2.0', 'url': 'https://github.com/pyodide/pyodide', 'text': 'Pyodide is loaded from the jsDelivr network when you first run Python, and is not part of the PatOS files. It is distributed under the Mozilla Public License, Version 2.0: https://www.mozilla.org/MPL/2.0/ . Its source code is available at https://github.com/pyodide/pyodide . Python itself is under the Python Software Foundation License.'}
]
docs = {k: {'en': {'title': EN[k][0], 'body': EN[k][1]}, 'fr': {'title': FR[k][0], 'body': FR[k][1]}} for k in EN}
js = ('/* The long legal texts of Settings › Legal & Regulatory, in English and French, and the licenses of the open-source parts\n'
      '   (copied word for word from their files in vendor/). Generated: edit the sources, not this file. Loaded only when the\n'
      '   page opens (PatOS.lazyExports in js/legal.js). */\n'
      'PatOS.legalDocs = ' + json.dumps({'updated': '2026-11-14', 'docs': docs, 'oss': oss}, ensure_ascii=False, indent=0) + ';\n')
open(R + 'js/apps/legal-docs.js', 'w').write(js)
print(len(js))
