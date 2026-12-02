# -*- coding: utf-8 -*-
"""
把 app/ 打包成单文件 index.html（所有 CSS/JS 内联）。
用途：丢到任意静态托管（GitHub Pages / Netlify / Vercel / 对象存储 / 任意虚拟主机），
      得到一个 https 链接，微信里直接点开就能刷题。
"""
import io, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, 'app')
OUT_DIR = os.path.join(ROOT, 'dist')
OUT = os.path.join(OUT_DIR, 'index.html')


def read(p):
    return io.open(p, encoding='utf-8').read()


def main():
    html = read(os.path.join(APP, 'index.html'))

    # 1) 内联 CSS
    def css_sub(m):
        href = m.group(1)
        path = os.path.join(APP, href)
        data = read(path)
        return '<style>\n' + data + '\n</style>'

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css_sub, html)

    # 2) 内联 JS（保持顺序）
    def js_sub(m):
        src = m.group(1)
        path = os.path.join(APP, src)
        data = read(path)
        # 防止 </script> 提前闭合
        data = data.replace('</script>', '<\\/script>')
        return '<script>\n' + data + '\n</script>'

    html = re.sub(r'<script src="([^"]+)"></script>', js_sub, html)

    # 3) 移除本地服务才需要的错误探针（保留也无害，但单文件版更干净）
    #    保留，便于线上排查问题。

    os.makedirs(OUT_DIR, exist_ok=True)
    io.open(OUT, 'w', encoding='utf-8', newline='\n').write(html)
    size = os.path.getsize(OUT)
    print('written:', OUT)
    print('size: %.1f KB' % (size / 1024.0))

    # 简单校验：不应残留外部引用（排除 JS 字符串里的动态拼接）
    left = re.findall(r'<(?:script|link)[^>]+(?:src|href)="(?!data:)([^"]+)"', html)
    left = [x for x in left if not x.startswith('http')]
    if left:
        print('WARN 仍存在外部引用:', left)
    else:
        print('OK 无外部依赖，单文件自包含')

    # 校验关键内容都在
    for token in ['BANK_PACK', 'xlsx.js', 'A.start = start']:
        if token not in html:
            print('WARN 缺少标记:', token)


if __name__ == '__main__':
    main()
