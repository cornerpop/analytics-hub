# Analytics Hub

**Corner Pop**, **Cogito**, **3 Rivals** (ve ileride eklenecek yeni kanallar + web siteleri) için tek ekran sosyal medya etkileşim ve yorum takip paneli.

## 1. Hızlı Yerel Önizleme (Demo Verisiyle)
1. `paneli_ac.command` dosyasına çift tıkla (otomatik boş port seçer, örn. `http://127.0.0.1:8787`).
2. Tarayıcıda panel demo verileriyle otomatik açılır.

## 2. Gerçek Hesaplarını Bağlama
1. `.env.example` dosyasını `.env` adıyla kopyala ve sadece kendi bilgisayarında doldur:
   - `YOUTUBE_API_KEY`: Google Cloud Console'dan tek bir ücretsiz **YouTube Data API v3** anahtarı alman tüm YouTube kanalların için yeterlidir.
   - `sources.json` içindeki her YouTube hesabının `handle` (örn. `@cornerpop`) veya `channel_id` alanını kendi kanalınla güncelle.
   - Instagram ve Facebook için mevcut projelerindeki `ig_user_id` / `access_token` değerlerini `.env` içine ekle.
2. `guncelle.command` dosyasına çift tıkla — gerçek veriler `docs/data/` altına yazılır.

## 3. Telefondan Erişim (GitHub Pages + Otomatik Güncelleme)
1. Bu klasörü GitHub'da yeni bir repoya push et.
2. GitHub Repo → **Settings → Pages → Source**: `Deploy from a branch`, Branch: `main`, Folder: `/docs` seç.
3. GitHub Repo → **Settings → Secrets and variables → Actions** altına `.env` dosyasındaki anahtarları ekle.
4. **Actions → Update Analytics Hub → Run workflow** ile ilk canlı veriyi çek. Artık günde 2 kez (09:00 ve 21:00 TR) otomatik güncellenir; GitHub Pages linkini telefonunun ana ekranına ekleyebilirsin.

## 4. Yeni Kanal veya Web Sitesi Ekleme
- **Yeni marka/kanal:** `sources.json` içindeki `brands` listesine yeni blok ekle.
- **Yeni web sitesi (GA4):** `sources.json` içindeki `websites` listesine `property_id` girip `enabled: true` yap; `requirements.txt` içindeki `google-analytics-data` satırını aç.
- **Hazır cevaplar:** `quick_replies.json` dosyasını düzenle.
