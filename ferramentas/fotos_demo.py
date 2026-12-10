"""2Kclick — gera as fotos ilustradas das lojas de demonstração (produtos, logos e capas) em web/assets/demo/.
Cada imagem é desenhada em SVG e fotografada no Chrome em JPG. Rodar de novo recria todas as imagens.
Uso: python3 ferramentas/fotos_demo.py"""
import os, math, random
from playwright.sync_api import sync_playwright

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SAIDA = os.path.join(RAIZ, "web", "assets", "demo")
W = 640

# ---------------------------------------------------------------- base
def fundo(c1, c2, chao=True):
    return f'''<defs><radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="{c1}"/><stop offset="1" stop-color="{c2}"/></radialGradient>
    <filter id="sombra" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="14" stdDeviation="14" flood-color="#000" flood-opacity=".28"/></filter>
    <filter id="leve" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#000" flood-opacity=".22"/></filter>
    <linearGradient id="brilho" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".45" stop-color="#fff" stop-opacity=".55"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <rect width="{W}" height="{W}" fill="url(#bg)"/>''' + (f'<ellipse cx="320" cy="560" rx="230" ry="34" fill="#000" opacity=".12"/>' if chao else '')

def svg(corpo):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {W}" width="{W}" height="{W}" font-family="Arial, Helvetica, sans-serif">{corpo}</svg>'

def escurecer(hexc, f):
    h = hexc.lstrip("#"); r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return "#%02x%02x%02x" % tuple(max(0, min(255, int(v * f))) for v in (r, g, b))

# ---------------------------------------------------------------- pizza
def pizza(sabor, sabor2=None, seed=1):
    R = random.Random(seed)
    s = fundo("#fff3df", "#e9c79a")
    s += '<g filter="url(#sombra)"><circle cx="320" cy="320" r="262" fill="#9a6230"/><circle cx="320" cy="320" r="252" fill="#b97a3f"/>'
    s += ''.join(f'<path d="M{320 + 250 * math.cos(a)} {320 + 250 * math.sin(a)}A250 250 0 0 1 {320 + 250 * math.cos(a + .3)} {320 + 250 * math.sin(a + .3)}" stroke="#a86c35" stroke-width="2" fill="none"/>' for a in [i * .7 for i in range(9)])
    s += '</g><circle cx="320" cy="320" r="228" fill="#d99a4e"/><circle cx="320" cy="320" r="214" fill="#e8b061"/>'
    s += '<circle cx="320" cy="320" r="200" fill="#c8402a"/>'
    # queijo derretido
    for _ in range(26):
        a, d = R.uniform(0, 6.28), R.uniform(0, 165)
        s += f'<circle cx="{320 + d * math.cos(a):.0f}" cy="{320 + d * math.sin(a):.0f}" r="{R.uniform(30, 52):.0f}" fill="#f7d774"/>'
    s += '<circle cx="320" cy="320" r="198" fill="none" stroke="#f3c95c" stroke-width="6" opacity=".7"/>'
    def cobertura(tipo, lado=None):
        out = ""
        def ponto():
            while True:
                a, d = R.uniform(0, 6.28), math.sqrt(R.uniform(0, 1)) * 175
                x, y = 320 + d * math.cos(a), 320 + d * math.sin(a)
                if lado is None or (lado == "e" and x < 314) or (lado == "d" and x > 326): return x, y
        if tipo == "calabresa":
            for _ in range(16 if lado else 26):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="22" fill="#b0303a"/><circle cx="{x:.0f}" cy="{y:.0f}" r="22" fill="none" stroke="#7d1f27" stroke-width="3"/>'
                out += ''.join(f'<circle cx="{x + R.uniform(-12, 12):.0f}" cy="{y + R.uniform(-12, 12):.0f}" r="2.6" fill="#f0c2a0"/>' for _ in range(5))
            for _ in range(10 if lado else 18):
                x, y = ponto(); out += f'<path d="M{x - 14:.0f} {y:.0f}q14 -12 28 0" stroke="#b07fd0" stroke-width="5" fill="none" stroke-linecap="round"/>'
        elif tipo == "mussarela":
            for _ in range(10 if lado else 16):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="9" fill="#2b2b2b"/><circle cx="{x:.0f}" cy="{y:.0f}" r="3.5" fill="#6b6b6b"/>'
            for _ in range(10):
                x, y = ponto(); out += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="16" ry="9" fill="#e23b2f"/>'
        elif tipo == "frango":
            for _ in range(26 if lado else 44):
                x, y = ponto(); out += f'<rect x="{x - 9:.0f}" y="{y - 7:.0f}" width="{R.uniform(14, 22):.0f}" height="{R.uniform(10, 15):.0f}" rx="5" fill="#f1dcb0" stroke="#d4b47a" stroke-width="2"/>'
            for _ in range(18 if lado else 30):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="4.5" fill="#f3d23a"/>'
            for _ in range(12):
                x, y = ponto(); out += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="15" ry="11" fill="#fffaf0" opacity=".9"/>'
        elif tipo == "camarao":
            for _ in range(10 if lado else 16):
                x, y = ponto(); r = R.uniform(0, 360)
                out += f'<g transform="translate({x:.0f} {y:.0f}) rotate({r:.0f})"><path d="M-18 6a18 18 0 1 1 30 -8" stroke="#ff8a50" stroke-width="13" fill="none" stroke-linecap="round"/><path d="M-18 6a18 18 0 1 1 30 -8" stroke="#ffc09a" stroke-width="4" fill="none" stroke-dasharray="4 6"/></g>'
            for _ in range(14):
                x, y = ponto(); out += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="14" ry="10" fill="#fffaf0"/>'
        elif tipo == "portuguesa":
            for _ in range(7 if lado else 12):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="19" fill="#fffef6"/><circle cx="{x:.0f}" cy="{y:.0f}" r="9" fill="#ffb21f"/>'
            for _ in range(10 if lado else 16):
                x, y = ponto(); out += f'<rect x="{x - 12:.0f}" y="{y - 9:.0f}" width="24" height="18" rx="3" fill="#f2a0a6" stroke="#d27880" stroke-width="2"/>'
            for _ in range(8 if lado else 12):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="8" fill="#3a5a2a"/>'
            for _ in range(8):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="14" fill="none" stroke="#c89be0" stroke-width="4"/>'
        elif tipo == "queijos":
            cores = ["#fff7dc", "#f7c948", "#fbe9a8", "#e8e2cf"]
            for _ in range(22 if lado else 34):
                x, y = ponto(); out += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="{R.uniform(16, 26):.0f}" ry="{R.uniform(12, 18):.0f}" fill="{R.choice(cores)}"/>'
            for _ in range(10):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="5" fill="#5a7bb5" opacity=".6"/>'
        elif tipo == "chocolate":
            out += '<circle cx="320" cy="320" r="200" fill="#4a2616"/>'
            for _ in range(30):
                x, y = ponto(); out += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{R.uniform(6, 12):.0f}" fill="{R.choice(["#e94b6a", "#fbe7ef", "#6b3a22"])}"/>'
        # orégano
        for _ in range(60 if not lado else 30):
            x, y = ponto(); out += f'<rect x="{x:.0f}" y="{y:.0f}" width="3" height="2" fill="#3f6b2a"/>'
        return out
    if sabor2:
        s += f'<g>{cobertura(sabor, "e")}</g><g>{cobertura(sabor2, "d")}</g><line x1="320" y1="110" x2="320" y2="530" stroke="#8a5328" stroke-width="5" opacity=".7"/>'
    else:
        s += cobertura(sabor)
    for k in range(4):
        a = k * math.pi / 4
        s += f'<line x1="{320 - 228 * math.cos(a):.0f}" y1="{320 - 228 * math.sin(a):.0f}" x2="{320 + 228 * math.cos(a):.0f}" y2="{320 + 228 * math.sin(a):.0f}" stroke="#7a4520" stroke-width="3" opacity=".45"/>'
    return svg(s)

# ---------------------------------------------------------------- hambúrguer
def burger(tipo="classico", batata=False):
    s = fundo("#fff0d6", "#e7a85a")
    if batata: s += caixa_batata(470, 300, .62)
    x = 250 if batata else 320
    s += f'<g filter="url(#sombra)" transform="translate({x} 0)">'
    y = 470
    s += f'<ellipse cx="0" cy="{y + 18}" rx="175" ry="28" fill="#c5813e"/><path d="M-175 {y + 18}q0-46 30-50h290q30 4 30 50z" fill="#d99550"/>'
    y -= 34
    camadas = {"classico": ["carne", "queijo", "tomate", "alface"], "duplo": ["carne", "queijo", "carne", "queijo", "alface"],
               "bacon": ["carne", "queijo", "bacon", "alface"], "salada": ["carne", "queijo", "tomate", "cebola", "alface", "alface"],
               "frango": ["frango", "queijo", "tomate", "alface"], "smash": ["carne_fina", "queijo", "carne_fina", "queijo", "cebola"]}[tipo]
    for c in camadas:
        if c == "carne":
            s += f'<rect x="-178" y="{y - 30}" width="356" height="42" rx="21" fill="#5a2f1a"/><rect x="-178" y="{y - 30}" width="356" height="14" rx="7" fill="#7a4428"/>'
            s += ''.join(f'<circle cx="{-150 + i * 30}" cy="{y - 8}" r="3" fill="#3a1d0f"/>' for i in range(11)); y -= 34
        elif c == "carne_fina":
            s += f'<path d="M-185 {y}q10-26 40-24h290q30-2 40 24q-10 10-40 8h-290q-30 2-40-8z" fill="#4e2814"/>'; y -= 24
        elif c == "frango":
            s += f'<rect x="-180" y="{y - 34}" width="360" height="46" rx="23" fill="#d8962f"/>' + ''.join(f'<circle cx="{-160 + i * 26}" cy="{y - 14 + (i % 2) * 8}" r="5" fill="#f2c063"/>' for i in range(13)); y -= 38
        elif c == "queijo":
            s += f'<path d="M-170 {y - 6}h340l-20 10-30 34-26-34h-90l-34 46-30-46h-70l-30 26z" fill="#ffc21a"/><rect x="-170" y="{y - 12}" width="340" height="12" fill="#ffd34d"/>'; y -= 12
        elif c == "bacon":
            s += f'<path d="M-180 {y}q30-22 60 0t60 0t60 0t60 0t60 0t60 0v12q-30-22-60 0t-60 0t-60 0t-60 0t-60 0t-60 0z" fill="#b83a2e"/><path d="M-180 {y + 4}q30-22 60 0t60 0t60 0t60 0t60 0t60 0" stroke="#f3b49a" stroke-width="4" fill="none"/>'; y -= 16
        elif c == "tomate":
            s += f'<rect x="-160" y="{y - 16}" width="150" height="20" rx="10" fill="#e63c2e"/><rect x="10" y="{y - 16}" width="150" height="20" rx="10" fill="#e63c2e"/>'; y -= 16
        elif c == "cebola":
            s += f'<rect x="-168" y="{y - 10}" width="336" height="12" rx="6" fill="#d9b8e6" stroke="#a87bc4" stroke-width="2"/>'; y -= 10
        elif c == "alface":
            s += f'<path d="M-190 {y}' + ''.join(f'q{19} {-26 if i % 2 else -6} 38 0' for i in range(10)) + f'v10h-380z" fill="#6cbf3a"/>'; y -= 12
    s += f'<path d="M-180 {y + 6}q0-150 180-150t180 150z" fill="#d9883a"/><path d="M-180 {y + 6}q0-150 180-150t180 150" fill="none" stroke="#b86a26" stroke-width="4"/>'
    s += f'<path d="M-120 {y - 70}q60-50 150-36" stroke="#f3b878" stroke-width="16" fill="none" stroke-linecap="round" opacity=".7"/>'
    R = random.Random(len(tipo))
    for _ in range(26):
        a = R.uniform(.2, 2.9); d = R.uniform(40, 150)
        s += f'<ellipse cx="{d * math.cos(a) * (1 if R.random() < .5 else -1):.0f}" cy="{y - 18 - d * math.sin(a) * .55:.0f}" rx="6" ry="3.5" fill="#fff4d8" transform="rotate({R.uniform(-40, 40):.0f} 0 {y - 40})"/>'
    s += '</g>'
    return svg(s)

def caixa_batata(cx, cy, esc=1.0):
    R = random.Random(7); s = f'<g filter="url(#sombra)" transform="translate({cx} {cy}) scale({esc})">'
    for i in range(16):
        x = -110 + i * 14 + R.uniform(-4, 4); h = R.uniform(130, 190); r = R.uniform(-10, 10)
        s += f'<rect x="{x:.0f}" y="{-h + 60:.0f}" width="22" height="{h:.0f}" rx="5" fill="{R.choice(["#ffcf3f", "#f5b82e", "#ffd95c"])}" stroke="#d89a1e" stroke-width="2" transform="rotate({r:.0f} {x:.0f} 60)"/>'
    s += '<path d="M-140 40h280l-30 230h-220z" fill="#d6262b"/><path d="M-140 40h280l-8 50h-264z" fill="#b51d22"/><circle cx="0" cy="160" r="46" fill="#ffd200"/><text x="0" y="176" text-anchor="middle" font-size="46" font-weight="900" fill="#d6262b">K</text></g>'
    return s

def batata(tipo="frita"):
    s = fundo("#fff0d6", "#e7a85a")
    if tipo == "frita": s += caixa_batata(320, 280, 1.15)
    else:
        s += '<g filter="url(#sombra)"><ellipse cx="320" cy="400" rx="240" ry="120" fill="#fff"/><ellipse cx="320" cy="390" rx="210" ry="96" fill="#f4f1ea"/>'
        R = random.Random(3)
        for i in range(9):
            x, y = 200 + (i % 3) * 120 + R.uniform(-10, 10), 330 + (i // 3) * 50 + R.uniform(-8, 8)
            s += f'<ellipse cx="{x:.0f}" cy="{y:.0f}" rx="58" ry="40" fill="#d99a35"/><ellipse cx="{x:.0f}" cy="{y:.0f}" rx="30" ry="18" fill="#f4f1ea"/><ellipse cx="{x:.0f}" cy="{y:.0f}" rx="58" ry="40" fill="none" stroke="#b97920" stroke-width="5" stroke-dasharray="3 7"/>'
        s += '</g>'
    return svg(s)

# ---------------------------------------------------------------- açaí e sorvete
def acai(tipo="copo", seed=2):
    R = random.Random(seed); s = fundo("#f4e6ff", "#a970d6")
    if tipo == "copo":
        s += '<g filter="url(#sombra)"><path d="M190 200h260l-34 340q-2 20-22 20h-148q-20 0-22-20z" fill="#5b1f6e" opacity=".92"/><path d="M190 200h260l-34 340q-2 20-22 20h-148q-20 0-22-20z" fill="url(#brilho)" opacity=".5"/>'
        s += '<path d="M196 260q60 30 124 0t124 0" stroke="#9c5fc0" stroke-width="6" fill="none" opacity=".6"/><path d="M204 360q60 30 116 0t118 0" stroke="#e7e1f0" stroke-width="10" fill="none" opacity=".8"/>'
        s += '<ellipse cx="320" cy="200" rx="138" ry="34" fill="#4a1259"/>'
        topo = 170
    else:
        s += '<g filter="url(#sombra)"><path d="M110 300h420q-10 200-210 220q-200-20-210-220z" fill="#fff"/><path d="M110 300h420q-4 40-22 70h-376q-18-30-22-70z" fill="#eee"/><ellipse cx="320" cy="300" rx="210" ry="56" fill="#4a1259"/>'
        topo = 280
    # complementos
    for _ in range(14):
        x = R.uniform(220, 420) if tipo == "copo" else R.uniform(150, 490); y = topo + R.uniform(-6, 36)
        s += f'<circle cx="{x:.0f}" cy="{y:.0f}" r="18" fill="#fff6c9" stroke="#e8d38a" stroke-width="3"/>'
    for _ in range(5):
        x = R.uniform(230, 410) if tipo == "copo" else R.uniform(170, 470); y = topo + R.uniform(-10, 30)
        s += f'<path d="M{x:.0f} {y + 22:.0f}q-26-26 0-44q26 18 0 44z" fill="#e8283d"/><path d="M{x - 8:.0f} {y - 22:.0f}l8 6 8-6" stroke="#3c8c2e" stroke-width="5" fill="none"/>'
    for _ in range(40):
        x = R.uniform(210, 430) if tipo == "copo" else R.uniform(140, 500); y = topo + R.uniform(-4, 40)
        s += f'<rect x="{x:.0f}" y="{y:.0f}" width="9" height="7" rx="2" fill="{R.choice(["#c58a3c", "#a86e2a", "#e0b062"])}"/>'
    s += f'<path d="M{230 if tipo == "copo" else 160} {topo - 10}q40 30 80 0t80 0t80 0" stroke="#fff3df" stroke-width="9" fill="none" stroke-linecap="round"/>'
    if tipo == "copo": s += '<rect x="360" y="60" width="16" height="170" rx="6" fill="#ff4fa3" transform="rotate(14 368 150)"/>'
    s += '</g>'
    return svg(s)

def sorvete(tipo, cores, seed=3):
    R = random.Random(seed); s = fundo("#e8f7ff", "#7ec3ea")
    s += '<g filter="url(#sombra)">'
    def bola(x, y, r, c):
        return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/><path d="M{x - r} {y + 8}' + ''.join(f'q{r / 4:.0f} 18 {r / 2:.0f} 0' for _ in range(4)) + f'" fill="{c}"/><ellipse cx="{x - r * .35:.0f}" cy="{y - r * .4:.0f}" rx="{r * .28:.0f}" ry="{r * .16:.0f}" fill="#fff" opacity=".45"/>'
    if tipo == "casquinha":
        s += '<path d="M240 300l80 250 80-250z" fill="#d9a05b"/>' + ''.join(f'<path d="M{240 + i * 24} 300l{60 - i * 12} 190" stroke="#b47a3a" stroke-width="3"/>' for i in range(7)) + ''.join(f'<path d="M{400 - i * 24} 300l{-60 + i * 12} 190" stroke="#b47a3a" stroke-width="3"/>' for i in range(7))
        for i, c in enumerate(cores[:2]): s += bola(320, 270 - i * 100, 92 - i * 6, c)
    elif tipo == "copinho":
        s += '<path d="M200 330h240l-28 220h-184z" fill="#fff"/><path d="M200 330h240l-6 46h-228z" fill="#ff5c8a"/>'
        for i, c in enumerate(cores[:3]): s += bola(250 + i * 70, 300 - (i % 2) * 40, 72, c)
        s += '<path d="M380 160l70-90" stroke="#ffcc33" stroke-width="12" stroke-linecap="round"/>'
    elif tipo == "picole":
        s += '<rect x="304" y="400" width="32" height="160" rx="12" fill="#e7c08a"/>'
        s += f'<rect x="220" y="110" width="200" height="320" rx="90" fill="{cores[0]}"/><rect x="220" y="110" width="200" height="140" rx="90" fill="{cores[1] if len(cores) > 1 else cores[0]}"/><rect x="250" y="140" width="34" height="220" rx="17" fill="#fff" opacity=".3"/>'
    elif tipo == "pote":
        s += f'<path d="M170 250h300l-26 290h-248z" fill="#fff"/><rect x="160" y="210" width="320" height="56" rx="14" fill="{cores[0]}"/><rect x="185" y="330" width="270" height="120" rx="12" fill="{cores[0]}" opacity=".15"/>'
        s += f'<text x="320" y="390" text-anchor="middle" font-size="42" font-weight="900" fill="{escurecer(cores[0], .6)}">POLAR</text><text x="320" y="430" text-anchor="middle" font-size="26" font-weight="700" fill="{escurecer(cores[0], .6)}">{cores[2] if len(cores) > 2 else "2 litros"}</text>'
        s += bola(300, 190, 60, cores[1])
    elif tipo == "milkshake":
        s += f'<path d="M210 220h220l-30 330h-160z" fill="{cores[0]}" opacity=".95"/><path d="M210 220h220l-30 330h-160z" fill="url(#brilho)" opacity=".5"/>'
        s += '<path d="M200 220q20-70 70-60q20-60 70-30q60-20 70 40q40 10 30 50z" fill="#fffaf2"/><circle cx="330" cy="120" r="18" fill="#d81b3a"/><path d="M330 104q10-30 30-36" stroke="#3c8c2e" stroke-width="4" fill="none"/>'
        s += '<rect x="370" y="40" width="16" height="200" rx="7" fill="#ff4fa3" transform="rotate(12 378 140)"/>'
    elif tipo == "sundae":
        s += '<path d="M180 330q140 120 280 0z" fill="#e8f4ff" opacity=".9"/><rect x="300" y="420" width="40" height="100" fill="#e8f4ff"/><ellipse cx="320" cy="530" rx="90" ry="18" fill="#e8f4ff"/>'
        for i, c in enumerate(cores[:3]): s += bola(250 + i * 70, 300 - (i % 2) * 34, 66, c)
        s += '<path d="M220 260q50 40 100 0t100 0" stroke="#5b2a12" stroke-width="16" fill="none" stroke-linecap="round"/><circle cx="320" cy="200" r="20" fill="#d81b3a"/>'
    s += '</g>'
    return svg(s)

# ---------------------------------------------------------------- bebidas
def lata(cor, rotulo, sub="350 ml", cor_txt="#fff", fundo_c=("#eef6ff", "#9cc3e6")):
    s = fundo(*fundo_c)
    s += f'''<g filter="url(#sombra)"><rect x="220" y="110" width="200" height="420" rx="26" fill="{cor}"/>
    <rect x="226" y="100" width="188" height="30" rx="12" fill="#c9ced6"/><rect x="226" y="510" width="188" height="28" rx="12" fill="#b5bac3"/>
    <rect x="220" y="110" width="200" height="420" rx="26" fill="url(#brilho)" opacity=".55"/>
    <path d="M220 330q100-60 200 0v60q-100-60-200 0z" fill="#fff" opacity=".18"/>
    <text x="320" y="300" text-anchor="middle" font-size="{46 if len(rotulo) <= 5 else 34 if len(rotulo) <= 8 else 30}" font-weight="900" fill="{cor_txt}">{rotulo}</text>
    <text x="320" y="460" text-anchor="middle" font-size="24" font-weight="700" fill="{cor_txt}" opacity=".9">{sub}</text></g>'''
    return svg(s)

def garrafa(cor_liq, rotulo, sub, tipo="pet", cor_rot="#ffffff", txt="#1b1b1b", fundo_c=("#eef6ff", "#9cc3e6")):
    s = fundo(*fundo_c) + '<g filter="url(#sombra)">'
    if tipo == "pet":
        s += f'<rect x="290" y="70" width="60" height="40" rx="8" fill="{escurecer(cor_liq, .7)}"/><path d="M296 110h48q4 50 50 90v330q0 20-20 20h-108q-20 0-20-20v-330q46-40 50-90z" fill="{cor_liq}"/>'
        s += f'<rect x="246" y="300" width="148" height="130" fill="{cor_rot}"/><text x="320" y="360" text-anchor="middle" font-size="{30 if len(rotulo) < 9 else 22}" font-weight="900" fill="{txt}">{rotulo}</text><text x="320" y="398" text-anchor="middle" font-size="20" font-weight="700" fill="{txt}">{sub}</text>'
        s += '<path d="M296 110h48q4 50 50 90v330q0 20-20 20h-108q-20 0-20-20v-330q46-40 50-90z" fill="url(#brilho)" opacity=".5"/>'
    elif tipo == "longneck":
        s += f'<rect x="300" y="60" width="40" height="30" rx="6" fill="#d4af37"/><path d="M302 90h36v90q40 40 40 90v260q0 20-20 20h-76q-20 0-20-20v-260q0-50 40-90z" fill="{cor_liq}"/>'
        s += f'<ellipse cx="320" cy="390" rx="58" ry="74" fill="{cor_rot}"/><text x="320" y="390" text-anchor="middle" font-size="22" font-weight="900" fill="{txt}">{rotulo}</text><text x="320" y="420" text-anchor="middle" font-size="16" font-weight="700" fill="{txt}">{sub}</text>'
        s += '<path d="M302 90h36v90q40 40 40 90v260q0 20-20 20h-76q-20 0-20-20v-260q0-50 40-90z" fill="url(#brilho)" opacity=".4"/>'
    elif tipo == "vinho":
        s += f'<rect x="298" y="50" width="44" height="70" rx="6" fill="#7a1022"/><path d="M302 120h36v70q60 30 60 90v250q0 20-20 20h-116q-20 0-20-20v-250q0-60 60-90z" fill="{cor_liq}"/>'
        s += f'<rect x="250" y="340" width="140" height="130" rx="6" fill="{cor_rot}"/><text x="320" y="395" text-anchor="middle" font-size="24" font-weight="700" font-style="italic" fill="{txt}">{rotulo}</text><text x="320" y="430" text-anchor="middle" font-size="16" fill="{txt}">{sub}</text>'
        s += '<path d="M302 120h36v70q60 30 60 90v250q0 20-20 20h-116q-20 0-20-20v-250q0-60 60-90z" fill="url(#brilho)" opacity=".35"/>'
    elif tipo == "agua":
        s += f'<rect x="296" y="90" width="48" height="34" rx="6" fill="#1f7ae0"/><path d="M300 124h40q4 30 40 60v330q0 20-20 20h-80q-20 0-20-20v-330q36-30 40-60z" fill="#d6ecff" opacity=".85"/>'
        s += f'<rect x="262" y="300" width="116" height="110" fill="{cor_rot}"/><text x="320" y="350" text-anchor="middle" font-size="24" font-weight="900" fill="{txt}">{rotulo}</text><text x="320" y="382" text-anchor="middle" font-size="16" font-weight="700" fill="{txt}">{sub}</text>'
    elif tipo == "galao":
        s += '<rect x="290" y="60" width="60" height="50" rx="10" fill="#1f5fd0"/><path d="M200 140q0-30 120-30t120 30v380q0 30-120 30t-120-30z" fill="#9fd3ff" opacity=".85"/>'
        s += '<path d="M200 260h240M200 420h240" stroke="#7fb8ea" stroke-width="10"/><rect x="236" y="300" width="168" height="90" rx="10" fill="#fff"/><text x="320" y="340" text-anchor="middle" font-size="28" font-weight="900" fill="#1f5fd0">ÁGUA</text><text x="320" y="374" text-anchor="middle" font-size="20" font-weight="700" fill="#1f5fd0">20 litros</text>'
    elif tipo == "gelo":
        s += '<path d="M180 160h280l20 380h-320z" fill="#e8f6ff" opacity=".95"/>' + ''.join(f'<rect x="{200 + (i % 4) * 62}" y="{240 + (i // 4) * 70}" width="52" height="52" rx="10" fill="#cdeaff" stroke="#a9d6f5" stroke-width="3"/>' for i in range(16))
        s += '<rect x="210" y="190" width="220" height="60" rx="10" fill="#1f7ae0"/><text x="320" y="232" text-anchor="middle" font-size="30" font-weight="900" fill="#fff">GELO 5 kg</text>'
    elif tipo == "carvao":
        s += '<path d="M180 140h280l20 400h-320z" fill="#262626"/><rect x="210" y="230" width="220" height="150" rx="12" fill="#ff7a18"/><text x="320" y="300" text-anchor="middle" font-size="40" font-weight="900" fill="#fff">CARVÃO</text><text x="320" y="345" text-anchor="middle" font-size="22" font-weight="700" fill="#fff">3 kg</text>'
    elif tipo == "fardo":
        for i in range(6):
            x, y = 190 + (i % 3) * 90, 230 + (i // 3) * 140
            s += f'<rect x="{x}" y="{y}" width="80" height="180" rx="14" fill="{cor_liq}"/><text x="{x + 40}" y="{y + 100}" text-anchor="middle" font-size="16" font-weight="900" fill="{txt}">{rotulo}</text>'
        s += '<path d="M170 300h300v130h-300z" fill="#fff" opacity=".25"/><path d="M170 300h300v130h-300z" fill="url(#brilho)" opacity=".5"/>'
    s += '</g>'
    return svg(s)

def suco(cor, fruta):
    s = fundo("#fff8e6", "#f2c46b") + '<g filter="url(#sombra)">'
    s += f'<path d="M220 170h200l-22 370h-156z" fill="#ffffff" opacity=".55"/><path d="M226 220h188l-18 316h-152z" fill="{cor}"/><path d="M226 220h188l-18 316h-152z" fill="url(#brilho)" opacity=".5"/>'
    s += f'<circle cx="420" cy="190" r="56" fill="{fruta}"/><circle cx="420" cy="190" r="44" fill="{escurecer(fruta, 1.15)}"/>' + ''.join(f'<line x1="420" y1="190" x2="{420 + 44 * math.cos(k * math.pi / 4):.0f}" y2="{190 + 44 * math.sin(k * math.pi / 4):.0f}" stroke="#fff" stroke-width="3"/>' for k in range(8))
    s += '<rect x="290" y="80" width="16" height="200" rx="7" fill="#22c55e" transform="rotate(-10 298 180)"/></g>'
    return svg(s)

# ---------------------------------------------------------------- pratos à la carte
def prato(itens, seed=4, fundo_c=("#fff6ea", "#d9b48a")):
    R = random.Random(seed); s = fundo(*fundo_c)
    s += '<g filter="url(#sombra)"><circle cx="320" cy="320" r="260" fill="#ffffff"/><circle cx="320" cy="320" r="200" fill="#f6f4ef"/><circle cx="320" cy="320" r="258" fill="none" stroke="#e6e1d7" stroke-width="4"/></g>'
    pos = {1: [(320, 320)], 2: [(240, 320), (410, 320)], 3: [(250, 250), (410, 260), (320, 420)], 4: [(240, 240), (400, 240), (240, 400), (400, 400)]}[len(itens)]
    for (x, y), it in zip(pos, itens):
        if it == "arroz":
            s += f'<ellipse cx="{x}" cy="{y}" rx="92" ry="78" fill="#fbfaf4"/>' + ''.join(f'<ellipse cx="{x + R.uniform(-80, 80):.0f}" cy="{y + R.uniform(-62, 62):.0f}" rx="7" ry="3" fill="#ece8da" transform="rotate({R.uniform(0, 180):.0f} {x} {y})"/>' for _ in range(90))
        elif it == "feijao":
            s += f'<ellipse cx="{x}" cy="{y}" rx="88" ry="70" fill="#4a2a1c"/>' + ''.join(f'<ellipse cx="{x + R.uniform(-70, 70):.0f}" cy="{y + R.uniform(-55, 55):.0f}" rx="9" ry="6" fill="#6b3b26"/>' for _ in range(40))
        elif it == "bife":
            s += f'<path d="M{x - 100} {y}q0-70 90-74q110 4 110 70q-10 70-100 72q-100-4-100-68z" fill="#7a3a1c"/>' + ''.join(f'<line x1="{x - 70 + i * 34}" y1="{y - 50}" x2="{x - 100 + i * 34}" y2="{y + 50}" stroke="#4a1e0c" stroke-width="8" opacity=".8"/>' for i in range(6))
        elif it == "frango":
            s += f'<path d="M{x - 95} {y}q0-66 95-66q95 0 95 66t-95 66t-95-66z" fill="#d38a2a"/>' + ''.join(f'<circle cx="{x + R.uniform(-80, 80):.0f}" cy="{y + R.uniform(-50, 50):.0f}" r="4" fill="#f2c063"/>' for _ in range(30))
        elif it == "parmegiana":
            s += f'<path d="M{x - 105} {y}q0-72 105-72q105 0 105 72t-105 72t-105-72z" fill="#c8402a"/><path d="M{x - 80} {y - 10}q30-40 80-30q60 0 76 40q-20 50-80 44q-70 0-76-54z" fill="#f7d774"/>' + ''.join(f'<rect x="{x + R.uniform(-60, 60):.0f}" y="{y + R.uniform(-30, 30):.0f}" width="3" height="2" fill="#3f6b2a"/>' for _ in range(30))
        elif it == "peixe":
            s += f'<path d="M{x - 110} {y}q50-60 150-40l50-30v140l-50-30q-100 20-150-40z" fill="#e6a84c"/>' + ''.join(f'<path d="M{x - 60 + i * 30} {y - 30}q10 30 0 60" stroke="#c98a2a" stroke-width="4" fill="none"/>' for i in range(5)) + f'<ellipse cx="{x + 40}" cy="{y - 60}" rx="30" ry="14" fill="#f4e04d"/>'
        elif it == "salada":
            s += ''.join(f'<ellipse cx="{x + R.uniform(-60, 60):.0f}" cy="{y + R.uniform(-50, 50):.0f}" rx="34" ry="20" fill="{R.choice(["#5fbf3a", "#7fd14f", "#3e9b2a"])}" transform="rotate({R.uniform(0, 180):.0f} {x} {y})"/>' for _ in range(16))
            s += ''.join(f'<circle cx="{x + R.uniform(-55, 55):.0f}" cy="{y + R.uniform(-45, 45):.0f}" r="15" fill="#e63c2e"/>' for _ in range(5))
        elif it == "batata":
            s += ''.join(f'<rect x="{x + R.uniform(-80, 60):.0f}" y="{y + R.uniform(-60, 50):.0f}" width="{R.uniform(50, 80):.0f}" height="16" rx="5" fill="#ffcf3f" stroke="#d89a1e" stroke-width="2" transform="rotate({R.uniform(-60, 60):.0f} {x} {y})"/>' for _ in range(18))
        elif it == "macarrao":
            s += f'<circle cx="{x}" cy="{y}" r="130" fill="#f2cf6a"/>' + ''.join(f'<path d="M{x + R.uniform(-110, 60):.0f} {y + R.uniform(-90, 90):.0f}q30-30 60 0t60 0" stroke="#e5b84a" stroke-width="7" fill="none"/>' for _ in range(40))
            s += f'<path d="M{x - 70} {y - 10}q40-60 90-30q60-10 60 50q-20 50-80 40q-80 10-70-60z" fill="#c8302a"/>' + ''.join(f'<ellipse cx="{x + R.uniform(-40, 40):.0f}" cy="{y + R.uniform(-20, 40):.0f}" rx="10" ry="6" fill="#2f7d32"/>' for _ in range(5))
        elif it == "feijoada":
            s += f'<circle cx="{x}" cy="{y}" r="150" fill="#2a1712"/>' + ''.join(f'<ellipse cx="{x + R.uniform(-120, 120):.0f}" cy="{y + R.uniform(-110, 110):.0f}" rx="{R.uniform(8, 22):.0f}" ry="{R.uniform(6, 14):.0f}" fill="{R.choice(["#4a2a1c", "#8a3a2a", "#b5523a", "#3a1f14"])}"/>' for _ in range(70))
        elif it == "farofa":
            s += f'<ellipse cx="{x}" cy="{y}" rx="80" ry="60" fill="#e0b46a"/>' + ''.join(f'<circle cx="{x + R.uniform(-70, 70):.0f}" cy="{y + R.uniform(-50, 50):.0f}" r="3" fill="#b8863a"/>' for _ in range(60))
        elif it == "vinagrete":
            s += ''.join(f'<rect x="{x + R.uniform(-60, 50):.0f}" y="{y + R.uniform(-45, 40):.0f}" width="16" height="14" rx="3" fill="{R.choice(["#e63c2e", "#7fd14f", "#f4f1e0"])}"/>' for _ in range(40))
        elif it == "espetos":
            for k in range(3):
                yy = y - 90 + k * 90
                s += f'<rect x="{x - 200}" y="{yy - 4}" width="400" height="8" rx="4" fill="#c9a26b"/>'
                for j in range(5):
                    c = ["#7a3a1c", "#d38a2a", "#a6402a"][k]
                    s += f'<rect x="{x - 150 + j * 62}" y="{yy - 28}" width="52" height="56" rx="14" fill="{c}"/><line x1="{x - 140 + j * 62}" y1="{yy - 20}" x2="{x - 110 + j * 62}" y2="{yy + 20}" stroke="#2a120a" stroke-width="5" opacity=".5"/>'
    return svg(s)

# ---------------------------------------------------------------- roupas e calçados
def roupa(tipo, cor, estampa=None, fundo_c=("#fbeef4", "#e4b3c9")):
    s = fundo(*fundo_c) + '<g filter="url(#sombra)">'
    esc_ = escurecer(cor, .8)
    if tipo == "camiseta":
        p = "M240 110q80 40 160 0l120 60-40 90-50-24v304h-260v-304l-50 24-40-90z"
        s += f'<path d="{p}" fill="{cor}"/><path d="M280 116q40 30 80 0" stroke="{esc_}" stroke-width="10" fill="none"/><path d="{p}" fill="none" stroke="{esc_}" stroke-width="3"/>'
        s += f'<path d="M180 230l40-90M460 230l-40-90" stroke="{esc_}" stroke-width="3" opacity=".6"/>'
    elif tipo == "vestido":
        p = "M270 90h100l10 120q20 10 30 40l90 300h-360l90-300q10-30 30-40z"
        s += f'<path d="{p}" fill="{cor}"/><path d="M270 90l-10-40M370 90l10-40" stroke="{esc_}" stroke-width="8"/><path d="M250 250h140" stroke="{esc_}" stroke-width="12"/>'
        if estampa:
            R = random.Random(5)
            for _ in range(46):
                x, y = R.uniform(170, 470), R.uniform(130, 540)
                if abs(x - 320) < (y - 90) * .55 + 50: s += f'<g transform="translate({x:.0f} {y:.0f})">' + ''.join(f'<circle cx="{7 * math.cos(k * 1.256):.0f}" cy="{7 * math.sin(k * 1.256):.0f}" r="6" fill="{estampa}"/>' for k in range(5)) + '<circle r="4" fill="#ffd200"/></g>'
    elif tipo == "calca":
        p = "M220 90h200l30 450h-110l-20-300-20 300h-110z"
        s += f'<path d="{p}" fill="{cor}"/><path d="M220 130h200" stroke="{esc_}" stroke-width="6"/><path d="M320 130v110" stroke="{esc_}" stroke-width="4"/><path d="M240 150q30 50 70 20M400 150q-30 50-70 20" stroke="#e8c26a" stroke-width="3" fill="none" stroke-dasharray="6 5"/>'
    elif tipo == "moletom":
        p = "M240 120q80 40 160 0l110 70-30 330-60-10v40h-260v-40l-60 10-30-330z"
        s += f'<path d="{p}" fill="{cor}"/><path d="M260 120q60-90 120 0q-20 60-60 64q-40-4-60-64z" fill="{esc_}"/><path d="M250 400h140v60h-140z" fill="{esc_}" opacity=".6"/><path d="M300 190v60M340 190v60" stroke="#fff" stroke-width="4"/>'
    elif tipo == "bermuda":
        p = "M200 160h240l30 300h-130l-20-180-20 180h-130z"
        s += f'<path d="{p}" fill="{cor}"/><path d="M200 200h240" stroke="{esc_}" stroke-width="8"/>'
    elif tipo == "tenis":
        s += '<g transform="translate(0 40)">'
        s += f'<path d="M110 360q10-110 110-130l90-70q40-20 70 10l60 70q60 20 100 60q30 30 0 60h-430z" fill="{cor}"/>'
        s += f'<path d="M100 360h450q10 30-20 50h-410q-30-20-20-50z" fill="#f4f4f4" stroke="#cfcfcf" stroke-width="4"/><path d="M110 400h430" stroke="#d9d9d9" stroke-width="6"/>'
        s += f'<path d="M290 190l60 70M320 175l55 70M350 165l50 65" stroke="{"#ffffff" if cor != "#f5f5f5" else "#333"}" stroke-width="7" stroke-linecap="round"/>'
        s += f'<path d="M180 300q120-40 230 10" stroke="{esc_}" stroke-width="14" fill="none" stroke-linecap="round"/><circle cx="470" cy="305" r="8" fill="{esc_}"/></g>'
    elif tipo == "sandalia":
        s += f'<path d="M150 420q-30-80 40-120q130-50 250-20q90 30 60 120q-30 40-170 40q-150 0-180-20z" fill="#e7c59a" stroke="#c9a06b" stroke-width="4"/>'
        s += f'<path d="M260 300q60 60 150 0" stroke="{cor}" stroke-width="30" fill="none" stroke-linecap="round"/><path d="M200 330q30-90 70-60" stroke="{cor}" stroke-width="22" fill="none" stroke-linecap="round"/>'
        s += f'<path d="M150 420q30 30 180 30q150 0 170-40" stroke="{esc_}" stroke-width="10" fill="none"/>'
    elif tipo == "bota":
        s += f'<path d="M230 90h150v290q90 10 140 60q20 40-20 60h-290q-20-10-20-40z" fill="{cor}"/><path d="M190 500h320v34h-320z" fill="#3a2a20"/><path d="M230 90h150v30h-150z" fill="{esc_}"/>'
        s += f'<path d="M380 380q-40 20-80 0" stroke="{esc_}" stroke-width="6" fill="none"/>' + ''.join(f'<circle cx="{360}" cy="{150 + i * 40}" r="6" fill="#d4af37"/>' for i in range(5))
    s += '</g>'
    return svg(s)

# ---------------------------------------------------------------- mercadinho
def pacote(rotulo, sub, cor, cor2="#ffffff", tipo="saco", txt=None, fundo_c=("#eefbe8", "#9fd38a")):
    txt = txt or "#ffffff"; s = fundo(*fundo_c) + '<g filter="url(#sombra)">'
    if tipo == "saco":
        s += f'<path d="M190 120q130-20 260 0l20 420q-150 20-300 0z" fill="{cor}"/><path d="M190 120q130-20 260 0l4 50q-134-20-268 0z" fill="{escurecer(cor, .8)}"/>'
        s += f'<rect x="220" y="250" width="200" height="150" rx="18" fill="{cor2}"/><text x="320" y="315" text-anchor="middle" font-size="{38 if len(rotulo) < 8 else 28}" font-weight="900" fill="{cor}">{rotulo}</text><text x="320" y="360" text-anchor="middle" font-size="24" font-weight="700" fill="{cor}">{sub}</text>'
        s += '<text x="320" y="470" text-anchor="middle" font-size="22" font-weight="800" fill="#fff" opacity=".9">BOM PREÇO</text>'
    elif tipo == "caixa":
        s += f'<path d="M210 140h220v400h-220z" fill="{cor}"/><path d="M210 140l30-40h220l-30 40z" fill="{escurecer(cor, 1.15)}"/><path d="M430 140l30-40v400l-30 40z" fill="{escurecer(cor, .75)}"/>'
        s += f'<rect x="226" y="240" width="188" height="170" rx="12" fill="{cor2}"/><text x="320" y="310" text-anchor="middle" font-size="{36 if len(rotulo) < 8 else 26}" font-weight="900" fill="{txt if cor2 == cor else cor}">{rotulo}</text><text x="320" y="356" text-anchor="middle" font-size="22" font-weight="700" fill="{txt if cor2 == cor else cor}">{sub}</text>'
    elif tipo == "oleo":
        s += f'<rect x="292" y="80" width="56" height="40" rx="8" fill="#e0a800"/><path d="M296 120h48q0 40 40 60v340q0 20-20 20h-88q-20 0-20-20v-340q40-20 40-60z" fill="#ffcf2a" opacity=".92"/>'
        s += f'<rect x="258" y="300" width="124" height="120" fill="{cor}"/><text x="320" y="352" text-anchor="middle" font-size="28" font-weight="900" fill="#fff">{rotulo}</text><text x="320" y="390" text-anchor="middle" font-size="20" font-weight="700" fill="#fff">{sub}</text>'
        s += '<path d="M296 120h48q0 40 40 60v340q0 20-20 20h-88q-20 0-20-20v-340q40-20 40-60z" fill="url(#brilho)" opacity=".5"/>'
    elif tipo == "leite":
        s += f'<path d="M220 170h200v370h-200z" fill="#ffffff"/><path d="M220 170l40-70h120l40 70z" fill="#eeeeee"/><path d="M420 170l30-20v370l-30 20z" fill="#dcdcdc"/>'
        s += f'<rect x="220" y="300" width="200" height="140" fill="{cor}"/><text x="320" y="360" text-anchor="middle" font-size="36" font-weight="900" fill="#fff">{rotulo}</text><text x="320" y="404" text-anchor="middle" font-size="22" font-weight="700" fill="#fff">{sub}</text>'
    elif tipo == "ovos":
        s += '<path d="M120 300h400l-20 160h-360z" fill="#c9b79a"/>' + ''.join(f'<ellipse cx="{170 + (i % 5) * 75}" cy="{300 + (i // 5) * 0 - 10}" rx="30" ry="38" fill="#f1dcc0"/>' for i in range(5)) + ''.join(f'<ellipse cx="{170 + i * 75}" cy="{350}" rx="30" ry="38" fill="#ead2b3"/>' for i in range(5))
        s += '<rect x="230" y="400" width="180" height="44" rx="8" fill="#fff"/><text x="320" y="430" text-anchor="middle" font-size="22" font-weight="900" fill="#b5651d">12 OVOS</text>'
    elif tipo == "pao":
        s += '<path d="M140 360q0-140 180-140t180 140q0 60-60 70h-240q-60-10-60-70z" fill="#d99550"/>' + ''.join(f'<path d="M{200 + i * 60} 270q30 30 10 90" stroke="#b6702e" stroke-width="10" fill="none" stroke-linecap="round"/>' for i in range(4))
        s += '<path d="M180 300q60-60 160-50" stroke="#f3c588" stroke-width="16" fill="none" stroke-linecap="round" opacity=".7"/>'
    elif tipo == "banana":
        for k in range(5):
            s += f'<g transform="rotate({-28 + k * 12} 200 230)"><path d="M200 230q40 250 290 210q12 -4 4 -20q-210 20 -270 -200z" fill="{["#f9cf2a", "#ffd93b", "#ffe04f", "#ffd93b", "#ffe874"][k]}" stroke="#c99a12" stroke-width="4"/><circle cx="488" cy="428" r="7" fill="#5a3a12"/></g>'
        s += '<rect x="176" y="196" width="48" height="56" rx="12" fill="#6b4a1e"/>'
    elif tipo == "tomate":
        R = random.Random(9)
        for i in range(7):
            x, y = 200 + (i % 4) * 80 + (40 if i >= 4 else 0), 380 - (i // 4) * 90
            s += f'<circle cx="{x}" cy="{y}" r="64" fill="#e3342f"/><ellipse cx="{x - 20}" cy="{y - 24}" rx="16" ry="9" fill="#fff" opacity=".35"/><path d="M{x - 18} {y - 60}l18 10 18-10-8 18 8 6h-36l8-6z" fill="#3c8c2e"/>'
    elif tipo == "papel":
        for i in range(6):
            x, y = 210 + (i % 3) * 110, 250 + (i // 3) * 150
            s += f'<rect x="{x - 50}" y="{y - 60}" width="100" height="130" rx="20" fill="#fbfbfb" stroke="#e5e5e5" stroke-width="3"/><ellipse cx="{x}" cy="{y - 60}" rx="50" ry="14" fill="#efefef"/><ellipse cx="{x}" cy="{y - 60}" rx="14" ry="5" fill="#c9b79a"/>'
        s += f'<rect x="160" y="300" width="320" height="80" fill="{cor}" opacity=".9"/><text x="320" y="352" text-anchor="middle" font-size="30" font-weight="900" fill="#fff">{rotulo}</text>'
    elif tipo == "frasco":
        s += f'<rect x="296" y="80" width="48" height="40" rx="8" fill="{escurecer(cor, .7)}"/><path d="M270 120h100l20 40v360q0 20-20 20h-100q-20 0-20-20v-360z" fill="{cor}"/>'
        s += f'<rect x="262" y="290" width="116" height="130" rx="10" fill="#fff"/><text x="320" y="345" text-anchor="middle" font-size="24" font-weight="900" fill="{escurecer(cor, .7)}">{rotulo}</text><text x="320" y="380" text-anchor="middle" font-size="18" font-weight="700" fill="{escurecer(cor, .7)}">{sub}</text>'
        s += '<path d="M270 120h100l20 40v360q0 20-20 20h-100q-20 0-20-20v-360z" fill="url(#brilho)" opacity=".45"/>'
    elif tipo == "cafe":
        s += f'<path d="M220 120h200v420h-200z" fill="{cor}"/><path d="M220 120h200v40h-200z" fill="{escurecer(cor, .7)}"/>'
        s += f'<rect x="236" y="240" width="168" height="160" rx="80" fill="{cor2}"/><text x="320" y="315" text-anchor="middle" font-size="34" font-weight="900" fill="{cor}">{rotulo}</text><text x="320" y="355" text-anchor="middle" font-size="20" font-weight="700" fill="{cor}">{sub}</text>'
        s += '<path d="M220 120h200v420h-200z" fill="url(#brilho)" opacity=".25"/>'
    s += '</g>'
    return svg(s)

# ---------------------------------------------------------------- logos e capas
def logo(sigla, cor1, cor2, icone_svg=""):
    return svg(f'''<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{cor1}"/><stop offset="1" stop-color="{escurecer(cor1, .7)}"/></linearGradient></defs>
    <rect width="640" height="640" fill="url(#lg)"/><circle cx="320" cy="320" r="250" fill="none" stroke="{cor2}" stroke-width="14" opacity=".9"/>
    <g transform="translate(320 225) scale(.85)">{icone_svg}</g>
    <text x="320" y="485" text-anchor="middle" font-size="96" font-weight="900" fill="#fff" letter-spacing="2">{sigla}</text>''')

ICONES = {
    "pizza": '<path d="M0 -120l110 190h-220z" fill="#ffc94a"/><path d="M0 -120l110 190h-220z" fill="none" stroke="#d98a2b" stroke-width="10"/><circle cx="-20" cy="10" r="20" fill="#c62828"/><circle cx="30" cy="40" r="18" fill="#c62828"/><circle cx="0" cy="-50" r="14" fill="#c62828"/>',
    "burger": '<path d="M-120 0q0-110 120-110t120 110z" fill="#f0a040"/><rect x="-125" y="8" width="250" height="26" rx="13" fill="#6cbf3a"/><rect x="-120" y="36" width="240" height="34" rx="17" fill="#5a2f1a"/><path d="M-120 78h240q0 40-30 40h-180q-30 0-30-40z" fill="#f0a040"/>',
    "acai": '<path d="M-80 -60h160l-24 170h-112z" fill="#fff" opacity=".9"/><ellipse cx="0" cy="-60" rx="80" ry="22" fill="#4a1259"/><circle cx="-30" cy="-70" r="14" fill="#fff6c9"/><circle cx="20" cy="-74" r="12" fill="#e8283d"/>',
    "roupa": '<path d="M-60 -110q60 30 120 0l90 46-30 68-38-18v170h-164v-170l-38 18-30-68z" fill="#fff"/>',
    "carrinho": '<path d="M-130 -90h40l40 140h140l30-100h-190" stroke="#fff" stroke-width="20" fill="none" stroke-linejoin="round"/><circle cx="-30" cy="90" r="20" fill="#fff"/><circle cx="80" cy="90" r="20" fill="#fff"/>',
    "garrafa": '<rect x="-22" y="-130" width="44" height="40" rx="6" fill="#fff"/><path d="M-22 -90h44v40q40 30 40 70v130q0 20-20 20h-84q-20 0-20-20v-130q0-40 40-70z" fill="#fff"/>',
    "sorvete": '<path d="M-60 0l60 130 60-130z" fill="#e7c08a"/><circle cx="0" cy="-20" r="62" fill="#fff"/><circle cx="0" cy="-90" r="50" fill="#ffb3cf"/>',
    "prato": '<circle r="110" fill="#fff"/><circle r="76" fill="none" stroke="#e0e0e0" stroke-width="6"/><path d="M-150 -90v80M-165 -90v40M-135 -90v40M150 -90v180" stroke="#fff" stroke-width="12" stroke-linecap="round"/>',
    "espeto": '<rect x="-150" y="-6" width="300" height="12" rx="6" fill="#fff"/><rect x="-100" y="-40" width="56" height="80" rx="16" fill="#fff"/><rect x="-28" y="-40" width="56" height="80" rx="16" fill="#ffd2b0"/><rect x="44" y="-40" width="56" height="80" rx="16" fill="#fff"/>',
}

def capa(cor1, cor2, fotos):
    # banner 1200x400 com 3 fotos em círculo
    imgs = ''.join(f'<g transform="translate({760 + i * 150} {200 + (i % 2) * 20})"><clipPath id="c{i}"><circle r="{120 - i * 10}"/></clipPath><circle r="{126 - i * 10}" fill="#fff" opacity=".9"/><image href="{f}" x="-{130 - i * 10}" y="-{130 - i * 10}" width="{260 - i * 20}" height="{260 - i * 20}" clip-path="url(#c{i})"/></g>' for i, f in enumerate(fotos))
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" width="1200" height="400"><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="{cor1}"/><stop offset="1" stop-color="{escurecer(cor1, .55)}"/></linearGradient>
    <pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect width="20" height="40" fill="#fff" opacity=".05"/></pattern></defs>
    <rect width="1200" height="400" fill="url(#g)"/><rect width="1200" height="400" fill="url(#p)"/><circle cx="1000" cy="200" r="260" fill="{cor2}" opacity=".25"/>{imgs}</svg>'''

# ---------------------------------------------------------------- catálogo de imagens
def catalogo():
    I = {}
    # pizzaria
    for k in ["calabresa", "mussarela", "frango", "camarao", "portuguesa", "queijos", "chocolate"]: I[f"pizza-{k}"] = pizza(k, seed=sum(map(ord, k)))
    I["pizza-meio"] = pizza("calabresa", "frango", seed=11)
    I["combo-familia"] = pizza("portuguesa", "calabresa", seed=13)
    # hamburgueria
    for k in ["classico", "duplo", "bacon", "salada", "frango", "smash"]: I[f"burger-{k}"] = burger(k)
    I["combo-burger"] = burger("bacon", batata=True)
    I["batata-frita"] = batata("frita"); I["onion-rings"] = batata("onion")
    # açaí
    I["acai-copo"] = acai("copo", 2); I["acai-barca"] = acai("barca", 5)
    # sorveteria
    I["sorvete-casquinha"] = sorvete("casquinha", ["#ffb3cf", "#6b3a22"], 1)
    I["sorvete-copinho"] = sorvete("copinho", ["#ffe08a", "#ffb3cf", "#6b3a22"], 2)
    I["picole-morango"] = sorvete("picole", ["#ff6b8b", "#ff8fa8"], 3)
    I["picole-chocolate"] = sorvete("picole", ["#5b2a12", "#7a3a1c"], 4)
    I["picole-limao"] = sorvete("picole", ["#b9f27a", "#dff7b8"], 5)
    I["pote-flocos"] = sorvete("pote", ["#2b6cb0", "#fff7e6", "Flocos · 2 L"], 6)
    I["pote-napolitano"] = sorvete("pote", ["#c0265b", "#ffb3cf", "Napolitano · 2 L"], 7)
    I["milkshake-chocolate"] = sorvete("milkshake", ["#6b3a22"], 8)
    I["milkshake-morango"] = sorvete("milkshake", ["#ff8fa8"], 9)
    I["sundae"] = sorvete("sundae", ["#fff7e6", "#ffb3cf", "#6b3a22"], 10)
    # bebidas (marcas fictícias)
    I["lata-cola"] = lata("#c8102e", "COLA K", "lata 350 ml")
    I["lata-cola-zero"] = lata("#1b1b1b", "COLA K", "zero · 350 ml")
    I["lata-guarana"] = lata("#1e8f3a", "GUARANÁ", "lata 350 ml")
    I["lata-laranja"] = lata("#ff8a00", "LARANJA", "lata 350 ml")
    I["lata-uva"] = lata("#6a1b9a", "UVA", "lata 350 ml")
    I["lata-cerveja"] = lata("#f2c230", "PILSEN K", "lata 350 ml", "#7a1d10")
    I["lata-energetico"] = lata("#1238a8", "ENERGY", "lata 473 ml", "#e7ff3a")
    I["pet-cola"] = garrafa("#3a1210", "COLA K", "2 litros", cor_rot="#c8102e", txt="#fff")
    I["pet-guarana"] = garrafa("#6a3a10", "GUARANÁ", "2 litros", cor_rot="#1e8f3a", txt="#fff")
    I["pet-cola-1l"] = garrafa("#3a1210", "COLA K", "1 litro", cor_rot="#c8102e", txt="#fff")
    I["longneck"] = garrafa("#5a3210", "PILSEN K", "355 ml", tipo="longneck", cor_rot="#f2c230", txt="#7a1d10")
    I["vinho-tinto"] = garrafa("#3a0d16", "Vale K", "Tinto seco", tipo="vinho", cor_rot="#f4ecd8", txt="#5a0d1f")
    I["agua"] = garrafa("#d6ecff", "ÁGUA", "500 ml", tipo="agua", cor_rot="#1f7ae0", txt="#fff")
    I["agua-galao"] = garrafa("#9fd3ff", "", "", tipo="galao")
    I["gelo"] = garrafa("#fff", "", "", tipo="gelo")
    I["carvao"] = garrafa("#fff", "", "", tipo="carvao")
    I["fardo-cerveja"] = garrafa("#f2c230", "PILSEN", "", tipo="fardo", txt="#7a1d10")
    I["suco-laranja"] = suco("#ff9f1a", "#ffb02e"); I["suco-maracuja"] = suco("#f7d23a", "#ffd84a"); I["suco-uva"] = suco("#6a1b5a", "#8e3a7a")
    # pratos
    I["prato-executivo"] = prato(["arroz", "feijao", "bife", "salada"], 1)
    I["prato-frango"] = prato(["arroz", "feijao", "frango", "salada"], 2)
    I["prato-parmegiana"] = prato(["arroz", "parmegiana", "batata"], 3)
    I["prato-peixe"] = prato(["arroz", "peixe", "salada"], 4)
    I["prato-macarrao"] = prato(["macarrao"], 5)
    I["prato-feijoada"] = prato(["feijoada"], 6)
    I["prato-salada"] = prato(["salada"], 7)
    I["espetinhos"] = prato(["espetos"], 8)
    I["espeto-carne"] = prato(["espetos", "farofa", "vinagrete"], 9)
    # roupas e calçados (uma foto por cor)
    for n, c in [("preto", "#222222"), ("branco", "#f5f5f5"), ("azul", "#1e5bb8"), ("vermelho", "#c62828")]: I[f"camiseta-{n}"] = roupa("camiseta", c)
    I["vestido-floral-azul"] = roupa("vestido", "#bcd7f5", "#3a6fc4"); I["vestido-floral-rosa"] = roupa("vestido", "#f8c8d8", "#d0386a")
    for n, c in [("azul", "#2f4f86"), ("preta", "#1f1f24")]: I[f"calca-{n}"] = roupa("calca", c)
    for n, c in [("cinza", "#8e9399"), ("preto", "#26262b"), ("verde", "#2e6b45")]: I[f"moletom-{n}"] = roupa("moletom", c)
    for n, c in [("bege", "#d9c29b"), ("azul", "#3d6fa8")]: I[f"bermuda-{n}"] = roupa("bermuda", c)
    for n, c in [("branco", "#f5f5f5"), ("preto", "#202020"), ("azul", "#1e5bb8")]: I[f"tenis-{n}"] = roupa("tenis", c)
    for n, c in [("caramelo", "#b86a2a"), ("preta", "#202020")]: I[f"sandalia-{n}"] = roupa("sandalia", c)
    for n, c in [("marrom", "#6b3f22"), ("preta", "#1f1f1f")]: I[f"bota-{n}"] = roupa("bota", c)
    # mercadinho
    I["arroz"] = pacote("ARROZ", "Tipo 1 · 5 kg", "#1f7a3a")
    I["feijao"] = pacote("FEIJÃO", "Carioca · 1 kg", "#7a3a14")
    I["acucar"] = pacote("AÇÚCAR", "Cristal · 2 kg", "#1d5fc4")
    I["farinha"] = pacote("FARINHA", "Trigo · 1 kg", "#d97a00")
    I["macarrao"] = pacote("MACARRÃO", "Espaguete 500 g", "#e0a800", tipo="caixa", cor2="#fff")
    I["cafe"] = pacote("CAFÉ", "500 g", "#4a2616", "#f1dcc0", tipo="cafe")
    I["oleo"] = pacote("ÓLEO", "Soja 900 ml", "#1f7a3a", tipo="oleo")
    I["leite"] = pacote("LEITE", "Integral 1 L", "#1d5fc4", tipo="leite")
    I["ovos"] = pacote("", "", "#fff", tipo="ovos")
    I["pao"] = pacote("", "", "#fff", tipo="pao", fundo_c=("#fff6ea", "#e9c79a"))
    I["banana"] = pacote("", "", "#fff", tipo="banana")
    I["tomate"] = pacote("", "", "#fff", tipo="tomate")
    I["papel-higienico"] = pacote("Folha dupla · 12", "", "#1d5fc4", tipo="papel")
    I["detergente"] = pacote("LIMPA K", "500 ml", "#2bb3a3", tipo="frasco")
    I["sabao"] = pacote("SABÃO", "Pó · 1 kg", "#1d5fc4", "#ffffff", tipo="caixa")
    # logos
    I["logo-bella"] = logo("BM", "#c62828", "#ffb300", ICONES["pizza"])
    I["logo-acai"] = logo("AP", "#6a1b9a", "#7cb342", ICONES["acai"])
    I["logo-moda"] = logo("MB", "#ad1457", "#f8bbd0", ICONES["roupa"])
    I["logo-burger"] = logo("CK", "#ef6c00", "#3e2723", ICONES["burger"])
    I["logo-espeto"] = logo("EZ", "#4e342e", "#ff7043", ICONES["espeto"])
    I["logo-mercadinho"] = logo("BP", "#1f7a3a", "#ffd200", ICONES["carrinho"])
    I["logo-adega"] = logo("AG", "#0d47a1", "#4fc3f7", ICONES["garrafa"])
    I["logo-sorveteria"] = logo("SP", "#0288d1", "#ff80ab", ICONES["sorvete"])
    I["logo-restaurante"] = logo("SC", "#5d4037", "#ffb74d", ICONES["prato"])
    return I

CAPAS = {
    "capa-bella": ("#c62828", "#ffb300", ["pizza-calabresa", "pizza-meio", "pizza-camarao"]),
    "capa-acai": ("#6a1b9a", "#7cb342", ["acai-copo", "acai-barca", "milkshake-morango"]),
    "capa-moda": ("#ad1457", "#f8bbd0", ["vestido-floral-rosa", "tenis-branco", "camiseta-azul"]),
    "capa-burger": ("#ef6c00", "#3e2723", ["burger-bacon", "combo-burger", "batata-frita"]),
    "capa-espeto": ("#4e342e", "#ff7043", ["espetinhos", "espeto-carne", "lata-cerveja"]),
    "capa-mercadinho": ("#1f7a3a", "#ffd200", ["arroz", "banana", "leite"]),
    "capa-adega": ("#0d47a1", "#4fc3f7", ["fardo-cerveja", "vinho-tinto", "gelo"]),
    "capa-sorveteria": ("#0288d1", "#ff80ab", ["sorvete-casquinha", "sundae", "picole-morango"]),
    "capa-restaurante": ("#5d4037", "#ffb74d", ["prato-executivo", "prato-parmegiana", "prato-feijoada"]),
}

if __name__ == "__main__":
    os.makedirs(SAIDA, exist_ok=True)
    imgs = catalogo()
    with sync_playwright() as p:
        nav = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        pg = nav.new_page(viewport={"width": W, "height": W})
        for nome, s in imgs.items():
            pg.set_content(f'<html><body style="margin:0">{s}</body></html>')
            pg.screenshot(path=os.path.join(SAIDA, nome + ".jpg"), type="jpeg", quality=82)
        pg.set_viewport_size({"width": 1200, "height": 400})
        import base64
        for nome, (c1, c2, fotos) in CAPAS.items():
            hrefs = ["data:image/jpeg;base64," + base64.b64encode(open(os.path.join(SAIDA, f + ".jpg"), "rb").read()).decode() for f in fotos]
            pg.set_content(f'<html><body style="margin:0">{capa(c1, c2, hrefs)}</body></html>')
            pg.screenshot(path=os.path.join(SAIDA, nome + ".jpg"), type="jpeg", quality=80)
        nav.close()
    print(f"{len(imgs) + len(CAPAS)} imagens em {SAIDA}")
