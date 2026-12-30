"""新增 Ionicons 图标后运行 python3 scripts/subset_ionicons.py（需 fonttools）。
生成的 CSS 随代码提交，日常 Taro 构建无需 Python。
"""
import base64
import io
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

src = Path(__file__).resolve().parents[1] / 'src'
icons = src / 'assets/ionicons'
css = (icons / 'css/ionicons.min.css').read_text(encoding='utf-8')
mapping = dict(re.findall(r'\.ion-([\w-]+):before\s*{\s*content:\s*"\\([0-9a-f]+)"', css))

# 同时匹配直接传入的名称和三元表达式的两个分支。
names = set()
for folder in ('pages', 'components'):
  for path in (src / folder).rglob('*.js'):
    if 'towxml' not in path.parts:
      names.update(re.findall(r"""['"]((?:ios|md|logo)-[\w-]+)['"]""", path.read_text(encoding='utf-8')))
if not names or names - mapping.keys():
  raise ValueError(f'请检查图标名称，未匹配到的图标为 {names - mapping.keys()}')

points = {int(mapping[name], 16) for name in names}
font = TTFont(icons / 'fonts/ionicons.woff', recalcTimestamp=False)
if not points.issubset(font.getBestCmap()):
  raise ValueError('Ionicons 字体缺少所需字形')
subsetter = subset.Subsetter()
subsetter.populate(unicodes=points)
subsetter.subset(font)
buffer = io.BytesIO()
font.save(buffer)
data = base64.b64encode(buffer.getvalue()).decode('ascii')

# 保留原版授权说明、通用样式和码位，仅内嵌一份 WOFF。
header = css.split('@font-face')[0]
style = css.split('.ion, .ionicons,')[1].split('{', 1)[1].split('}', 1)[0]
selectors = [f'.ion-{name}:before' for name in sorted(names)]
output = header + f"""/* 由 scripts/subset_ionicons.py 生成 */
@font-face {{
  font-family: "Ionicons";
  src: url(data:font/woff;base64,{data}) format("woff");
  font-weight: normal;
  font-style: normal;
}}

"""
output += ',\n'.join(['.ion', '.ionicons'] + selectors) + ' {' + style + '}\n\n'
for name in sorted(names):
  output += f'.ion-{name}:before {{ content: "\\{mapping[name]}"; }}\n'
(icons / 'css/ionicons.subset.css').write_text(output, encoding='utf-8')
print(f'Ionicons {len(names)}/{len(mapping)}, {len(output.encode())} bytes')
