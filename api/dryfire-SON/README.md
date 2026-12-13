# Dry Fire Web Köprüsü — Vercel

Bu klasör **hem web sitesi** hem **veri API**’sidir.

Oyun → `POST/GET` ile buraya yazar/okur.  
Tarayıcı → aynı adreste canlı paneli gösterir.

## 1) Vercel’e yükle

1. [vercel.com](https://vercel.com) hesabı açın  
2. **Add New Project** → bu klasörü yükleyin:  
   `Tools/DryFireWebBridge/vercel-app`  
3. Framework: **Other**  
4. Deploy

CLI ile:

```bash
cd Tools/DryFireWebBridge/vercel-app
npx vercel login
npx vercel --prod
```

## 2) Redis (şart — çoklu oyuncu için)

Vercel fonksiyonları belleği paylaşmaz. Ücretsiz KV ekleyin:

1. Vercel proje → **Storage** → **Create** → **KV** (Upstash)  
2. Connect to project (env otomatik gelir: `KV_REST_API_URL`, `KV_REST_API_TOKEN`)  
3. Redeploy

`/health` cevabında `"storage":"redis"` görmelisiniz.

## 3) Oyuna bağla

Deploy URL örneği: `https://dryfire-web-bridge.vercel.app`

```ini
; Config/DefaultGame.ini
[DryFireWebBridge]
BaseUrl=https://dryfire-web-bridge.vercel.app
```

Sonra oyunu yeniden paketleyin.

## API (oyunla aynı yollar)

| Yol | İş |
|-----|-----|
| `POST /presence` | oyuncu adı |
| `POST /invite` | davet |
| `POST /invite/respond` | evet/hayır |
| `GET /lobby?name=` | davet/eşleşme |
| `POST /state` / `GET /state?name=` | konum-sağlık |
| `GET /health` / `GET /live` | panel |
