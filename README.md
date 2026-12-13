# HK ETA · 香港實時到站 PWA

Fast, mobile-friendly, zero-build personal Hong Kong Real-Time Bus, Minibus (GMB 80M core tracker) & MTR ETA Progressive Web App using official Hong Kong open-data APIs (`data.etagmb.gov.hk`, `data.etabus.gov.hk`, `rt.data.gov.hk`, `data.weather.gov.hk`).

## Deploy Free on GitHub Pages (with Automatic 24/7 80M Pattern Collection)

1. Create a new repository on [GitHub](https://github.com/new) (e.g., `hk-bus-eta`).
2. Push this folder to `main`:
   ```bash
   git init
   git add .
   git commit -m "Initial HK ETA PWA"
   git branch -M main
   git remote add origin https://github.com/<YOUR_USERNAME>/hk-bus-eta.git
   git push -u origin main
   ```
3. In your GitHub repo:
   - Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch**, pick **`main`** and **`/ (root)`**, then click **Save**.
   - Go to **Actions** and enable workflows if prompted. The `Collect GMB 80M Fleet Pattern` workflow automatically polls `data.etagmb.gov.hk` every 10 minutes between `07:00–22:00 HKT` and updates `data/80m-pattern.json`.
4. After ~1 minute, open `https://<YOUR_USERNAME>.github.io/hk-bus-eta/` on your phone:
   - **iPhone (Safari)**: Tap **Share** → **Add to Home Screen**.
   - **Android (Chrome)**: Tap **⋮ Menu** → **Install app / Add to Home screen**.
