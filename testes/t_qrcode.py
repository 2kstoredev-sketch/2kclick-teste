"""Confere o gerador de QR Code (web/assets/qrcode.js) lendo cada código com o leitor do OpenCV. Uso: python testes/t_qrcode.py"""
import json, os, subprocess, sys, numpy as np, cv2
textos = ["https://2kclick.com.br/loja/x", "https://2kclick.com.br/loja/bella-massa",
          "https://2kclick.com.br/loja/pizzaria-do-bairro-ze-e-maria?item=i2",
          "http://127.0.0.1:3000/loja/acai-da-praia?utm=qr&x=" + "a"*40,
          "https://2kclick.com.br/loja/" + "b"*90, "https://2kclick.com.br/loja/" + "c"*130,
          "https://2kclick.com.br/loja/" + "d"*175, "Açaí da Praia — ação ✓ " + "e"*20, "x"]
js = "const Q=require('./web/assets/qrcode.js');const t=JSON.parse(process.argv[1]);console.log(JSON.stringify(t.map(s=>Q.gerar(s).map(l=>l.map(v=>v?1:0)))))"
mats = json.loads(subprocess.check_output(["node", "-e", js, json.dumps(textos)], cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')))
det = cv2.QRCodeDetector(); ok = 0
for t, m in zip(textos, mats):
    a = np.array(m, dtype=np.uint8); a = np.pad(a, 4)
    img = np.where(np.kron(a, np.ones((8, 8), dtype=np.uint8)) == 1, 0, 255).astype(np.uint8)
    r, _, _ = det.detectAndDecode(img)
    v = (len(m) - 17) // 4
    print(f"v{v:2d} {'OK ' if r == t else 'FALHA'} {t[:50]!r} -> {r[:50]!r}"); ok += r == t
print(ok, "de", len(textos))
sys.exit(0 if ok == len(textos) else 1)
