# Engin • Açık Deniz

Engin, su seviyesine yakın bir kamerayla 360° etrafa bakabileceğiniz bir deniz simülasyonudur. Dalgalar gerçek zamanlı hesaplanır. Gündüz, gün batımı ve gece arasında geçiş yaptığınızda gökyüzü, suyun rengi ve yansımalar birlikte değişir.

**Hızlı başlangıç** · ZIP’i çıkarın, `Engin-Acik-Deniz-GitHub` klasöründe bir terminal açın ve aşağıdaki işletim sisteminize uygun komutu çalıştırın. Üç panorama pakette hazırdır. Uygulama için npm paketi, C++ derleyicisi, API anahtarı veya internet bağlantısı gerekmez.

## 1. Yerel kurulum

Güncel bir tarayıcı ve statik dosya sunucusu yeterlidir. Aşağıdaki komutlar Python 3.8 ve üzeriyle birlikte gelen sunucuyu kullanır. Python kurulu değilse [Python indirme sayfasından](https://www.python.org/downloads/) kurabilirsiniz.

### Windows

Dosya Gezgini’nde `README.md` dosyasının bulunduğu klasörü açın. Adres çubuğuna `powershell` yazıp Enter’a basın. Açılan pencerede şu komutu çalıştırın.

```powershell
py -3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

`py` komutu bulunamazsa ve Python 3 yüklüyse aynı komutu `python` ile çalıştırın.

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

### macOS ve Linux

Terminalde `README.md` ile aynı klasöre geçip sunucuyu başlatın.

```bash
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

### Simülasyonu açma

1. Terminal açıkken [http://127.0.0.1:8000/](http://127.0.0.1:8000/) adresine gidin. Açılışta gün batımını ve hareketli suyu görmelisiniz.
2. Manzarayı sürükleyin. Başlangıç açısına dönmek için suya çift tıklayın.
3. Sunucuyu kapatmak için terminalde **Ctrl + C** tuşlarına basın.

> `index.html` dosyasını doğrudan açtığınızda tarayıcı, yerel dosyalardan çalışan arka plan işlemlerini veya görsellerin okunmasını engelleyebilir. Yukarıdaki sunucu yalnızca kendi bilgisayarınızdan bağlantı kabul eder.

## 2. Kontroller

| İşlem | Fare, dokunmatik ekran veya klavye |
| --- | --- |
| Etrafa bakma | Fareyle veya tek parmakla sürükleyin. Klavyede yön tuşlarını kullanın. |
| Yakınlaştırma ve uzaklaştırma | Fare tekerleğini çevirin. |
| Bakış açısını ve yakınlaştırmayı sıfırlama | Çift tıklayın veya **R** ya da **Home** tuşuna basın. |
| Günün zamanını değiştirme | Alttaki seçenekleri kullanın. **1** gündüz, **2** gün batımı, **3** gece. |
| Dalga sesini açma ve kapatma | Sağ üstteki hoparlör simgesine basın. Ses başlangıçta kapalıdır. |
| Kontrolleri gizleme | Göz simgesini veya **H** tuşunu kullanın. |
| Kontrolleri geri getirme | Manzaraya bir kez dokunun ya da **H** veya **Esc** tuşuna basın. |
| Tam ekranı açma ve kapatma | Desteklenen tarayıcılarda sağ üstteki tam ekran simgesini veya **F** tuşunu kullanın. |

## 3. Proje yapısı

Bu projede `dist/` doğrudan düzenlenebilen uygulama kaynaklarını ve görselleri içerir. Bu klasörü silmeyin ve Git kapsamı dışında bırakmayın.

| Dosya | Görevi |
| --- | --- |
| `dist/index.html` | Sahne, kontrol düğmeleri ve betiklerin yüklenme sırası |
| `dist/style.css` | Tam ekran düzeni, mobil görünüm ve kontrol stilleri |
| `dist/view.js` | Kamera, kullanıcı girdileri, ses, ışık geçişleri ve çizim yöntemi seçimi |
| `dist/spectrum.js` | Dalga frekansları ve hızlı Fourier dönüşümüyle su yüksekliği ve eğim hesabı |
| `dist/ocean.js` | WebGL 2 çizimi, su yüzeyi geometrisi ve GLSL gölgelendiricileri |
| `dist/water.js` | İşlemciyle çalışan su çizimi ve Web Worker iletişimi |
| `dist/sky0.jpg`, `sky1.jpg`, `sky2.jpg` | Sırasıyla gündüz, gün batımı ve gece için 8192 × 2048 piksel panoramalar |
| `tools/sky.cpp` | Bulutları, gök cisimlerini ve ufuktaki araziyi üreten C++ kodu |
| `tools/render.sh` | Gökyüzü üreticisini derleyen ve çıktıyı üç JPEG dosyasına dönüştüren Bash betiği |
| `.gitignore` | Geçici dosyaları, yerel ayarları ve derleme çıktılarını Git dışında tutar. |

### Görüntü kalitesi ve performans

WebGL 2 kullanılabiliyorsa ekran kartı su yüzeyini ve gökyüzünü aynı karede çizer. Çözünürlük pencere boyutuna ve cihazın piksel yoğunluğuna bağlıdır. Üst sınır yaklaşık 8,3 milyon pikseldir (16:9 ekranda 3840 × 2160). Panorama boyutu ekran çözünürlüğünden bağımsızdır.

WebGL 2 kullanılamazsa uygulama otomatik olarak Web Worker ve Canvas 2D kullanır. Bu yolda su yüzeyi başlangıçta en fazla yaklaşık 2,1 milyon pikselle çizilir. İlk karelerde ölçülen süreye göre çözünürlük bir kez ayarlanır. Sabit bakışta ardışık karelerin renkleri harmanlanarak uzak dalgalardaki titreşim azaltılır.

## 4. Geliştirme ve yayınlama

HTML, CSS veya JavaScript dosyalarını düzenledikten sonra tarayıcıyı yenileyin. Ayrı bir derleme adımı yoktur. Dalga parametrelerini `dist/spectrum.js`, kamera ve ses ayarlarını `dist/view.js` içinde bulabilirsiniz. Yansımaları değiştirirken hem `dist/ocean.js` hem de `dist/water.js` yolunu kontrol edin.

Statik bir sunucuya taşımak için **yalnızca `dist/` içeriğini** aynı dizin yapısıyla yayınlayın. `index.html` giriş dosyasıdır. JavaScript dosyalarını ve JPEG’leri aynı kaynaktan sunun.

### İsteğe bağlı panorama üretimi

Bu adım yalnızca gökyüzü veya arazi üretim kodunu değiştirirseniz gerekir. Linux veya WSL ortamında **Bash**, **OpenMP destekli g++ (C++17)** ve **ImageMagick** içindeki `convert` komutu gerekir.

> Betik `dist/sky0.jpg`, `dist/sky1.jpg` ve `dist/sky2.jpg` dosyalarının üzerine yazar. Önce bir kopya alın. Betik geçici olarak `/tmp/sky` ve `/tmp/sky.rgb` yollarını kullanır. Aynı anda tek üretim çalıştırın.

Proje kökünde aşağıdaki komutu çalıştırın.

```bash
bash tools/render.sh 8192
```

Parametre panorama genişliğidir. Yükseklik genişliğin dörtte biridir. Hızlı bir deneme için ayrı bir proje kopyasında `bash tools/render.sh 1024` kullanabilirsiniz.

## 5. Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| Sunucu başlatılamıyor veya bağlantı noktası kullanımda | Komuttaki `8000` değerini `8080` yapın. Ardından [http://127.0.0.1:8080/](http://127.0.0.1:8080/) adresini açın. |
| Sayfa açılmıyor veya 404 hatası görünüyor | Terminalin `README.md` dosyasının bulunduğu klasörde olduğunu ve `dist/index.html` yolunun mevcut olduğunu doğrulayın. |
| Ekran siyah kalıyor veya su hareket etmiyor | Adresin `http://` ile başladığını kontrol edin. ZIP’in tamamını çıkarın. Tarayıcının geliştirici araçlarında eksik JavaScript veya JPEG dosyası olup olmadığına bakın. |
| Görüntü yavaş veya düşük çözünürlüklü | Tarayıcıda donanım hızlandırmayı kontrol edin. Grafik desteği yeniden açıldıysa mevcut sekmeyi kapatıp adresi yeni bir sekmede açın. |
| Değişiklikler görünmüyor | Windows ve Linux’ta **Ctrl + F5**, macOS’ta **Cmd + Shift + R** ile önbelleği atlayarak yenileyin. |
| Ses duyulmuyor | Hoparlör simgesine basın. Sekmenin ve cihazın sessize alınmadığını kontrol edin. |
| Tam ekran düğmesi görünmüyor | Tarayıcı tam ekran desteğini kısıtlıyor olabilir. Sayfayı ayrı bir sekmede açın veya **H** ile kontrolleri gizleyin. |
