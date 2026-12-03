import 'package:flutter/material.dart';
import '../services/page_voice_service.dart';
import '../services/tts_service.dart';

/// Tek bir kısa rehber adımı (az yazılı, büyük emojili).
class GuideStep {
  final String emoji;
  final String text;

  const GuideStep({
    required this.emoji,
    required this.text,
  });
}

/// Bir modül/ekran için kısa kullanım rehberi tanımı.
class ModuleGuideInfo {
  final String key;
  final String title;
  final String emoji;
  final Color accentColor;
  final List<GuideStep> steps;

  const ModuleGuideInfo({
    required this.key,
    required this.title,
    required this.emoji,
    required this.accentColor,
    required this.steps,
  });
}

/// Uygulamadaki tüm ekranlar için ortak, az yazılı, çarpılı ve `i` butonlu kullanım rehberi.
class ModuleGuideHelper {
  ModuleGuideHelper._();

  /// Testlerde açıkça true yapılmadığı sürece otomatik açılış mevcut widget testlerini kesintiye uğratmaz.
  static bool forceAutoShowInTests = false;

  static bool get _isTestEnvironment {
    final bindingName = WidgetsBinding.instance.runtimeType.toString();
    return bindingName.contains('Test');
  }

  static const Map<String, ModuleGuideInfo> guides = {
    'home': ModuleGuideInfo(
      key: 'home',
      title: 'Nasıl Kullanılır?',
      emoji: '🌟',
      accentColor: Color(0xFF2563EB),
      steps: [
        GuideStep(emoji: '🧩', text: 'İstediğin renkli kutuya dokun ve aç.'),
        GuideStep(emoji: '👤', text: 'Sol üstten profilini ve duygunu seç.'),
        GuideStep(emoji: 'ℹ️', text: 'Unutursan her sayfadaki (i) butonuna bas.'),
      ],
    ),
    'calendar': ModuleGuideInfo(
      key: 'calendar',
      title: 'Takvim Nasıl Kullanılır?',
      emoji: '📅',
      accentColor: Color(0xFF4F46E5),
      steps: [
        GuideStep(emoji: '➕', text: 'Boş saat kutusuna dokun, etkinlik ekle.'),
        GuideStep(emoji: '🔄', text: 'Üstten Günlük veya Haftalık takvime geç.'),
        GuideStep(emoji: '⬅️', text: 'Oklarla önceki ve sonraki haftaya bak.'),
      ],
    ),
    'timer': ModuleGuideInfo(
      key: 'timer',
      title: 'Kronometre Nasıl Kullanılır?',
      emoji: '⏱️',
      accentColor: Color(0xFF16A34A),
      steps: [
        GuideStep(emoji: '⏰', text: 'Süreyi seç ve Başlat butonuna dokun.'),
        GuideStep(emoji: '🔔', text: 'Sayaç Bitince kısmından zil sesi seç veya ekle.'),
        GuideStep(emoji: '⏹️', text: 'Süre bitince alarmı Durdur ile kapat.'),
      ],
    ),
    'tasks': ModuleGuideInfo(
      key: 'tasks',
      title: 'Görev Listesi Nasıl Kullanılır?',
      emoji: '✅',
      accentColor: Color(0xFFD97706),
      steps: [
        GuideStep(emoji: '☑️', text: 'Bitirdiğin göreve dokun ve işaretle.'),
        GuideStep(emoji: '➕', text: 'İstersen kendine yeni görev ekle.'),
      ],
    ),
    'self_eval': ModuleGuideInfo(
      key: 'self_eval',
      title: 'Kendini Değerlendirme',
      emoji: '😊',
      accentColor: Color(0xFF0D9488),
      steps: [
        GuideStep(emoji: '💬', text: 'Günün sorularını sırayla yanıtla.'),
        GuideStep(emoji: '💾', text: 'Bitince kaydet veya paylaş.'),
      ],
    ),
    'cash_ledger': ModuleGuideInfo(
      key: 'cash_ledger',
      title: 'Nakit Para Defteri',
      emoji: '💵',
      accentColor: Color(0xFF16A34A),
      steps: [
        GuideStep(emoji: '➕', text: 'Cüzdanındaki paraların adetini + ve - ile gir.'),
        GuideStep(emoji: '🛒', text: 'Alışverişi Başlat ile fotoğraf tara veya elle ekle.'),
        GuideStep(emoji: '🧾', text: 'Yaptığın alışverişleri aşağıda gör.'),
      ],
    ),
    'card_budget': ModuleGuideInfo(
      key: 'card_budget',
      title: 'Kredi Kartı Defteri',
      emoji: '💳',
      accentColor: Color(0xFF2563EB),
      steps: [
        GuideStep(emoji: '📊', text: 'Kalan kart limitini üstten takip et.'),
        GuideStep(emoji: '📸', text: 'Harcama ekle veya fiş/etiket tara.'),
      ],
    ),
    'lost_sos': ModuleGuideInfo(
      key: 'lost_sos',
      title: 'Kaybolma (Acil Yardım)',
      emoji: '🆘',
      accentColor: Color(0xFFDC2626),
      steps: [
        GuideStep(emoji: '🚨', text: 'Kaybolursan büyük yardım butonuna dokun.'),
        GuideStep(emoji: '📞', text: 'Aileni ara veya bilgi kartını güvendiğin birine göster.'),
      ],
    ),
    'disaster': ModuleGuideInfo(
      key: 'disaster',
      title: 'Afet ve Acil Durum',
      emoji: '🚨',
      accentColor: Color(0xFFE11D48),
      steps: [
        GuideStep(emoji: '📢', text: 'Acil durumda Düdük veya Fener butonuna bas.'),
        GuideStep(emoji: '🛡️', text: 'Deprem ve yangın adımlarına buradan bak.'),
      ],
    ),
    'free_time': ModuleGuideInfo(
      key: 'free_time',
      title: 'Serbest Zaman Planı',
      emoji: '🎨',
      accentColor: Color(0xFFEA580C),
      steps: [
        GuideStep(emoji: '✨', text: 'Boş zamanın için sevdiğin etkinliği seç.'),
        GuideStep(emoji: '📋', text: 'Adım adım planını oluştur ve takip et.'),
      ],
    ),
    'kitchen': ModuleGuideInfo(
      key: 'kitchen',
      title: 'Mutfak Rehberi',
      emoji: '🍳',
      accentColor: Color(0xFFD97706),
      steps: [
        GuideStep(emoji: '⚠️', text: 'Önce mutfak güvenlik kurallarına bak.'),
        GuideStep(emoji: '🥗', text: 'İstediğin tarifi seç, adım adım hazırla.'),
      ],
    ),
    'games_stories': ModuleGuideInfo(
      key: 'games_stories',
      title: 'Oyun ve Sosyal Öyküler',
      emoji: '🎮',
      accentColor: Color(0xFF7C3AED),
      steps: [
        GuideStep(emoji: '🎲', text: 'Eğitici oyunlardan birini seçip oyna.'),
        GuideStep(emoji: '📖', text: 'Sosyal öyküleri açıp dinleyerek öğren.'),
      ],
    ),
    'support_contacts': ModuleGuideInfo(
      key: 'support_contacts',
      title: 'Destek Kişilerim',
      emoji: '👥',
      accentColor: Color(0xFFDB2777),
      steps: [
        GuideStep(emoji: '📞', text: 'İstediğin kişiye dokunup hemen ara.'),
        GuideStep(emoji: '➕', text: 'Sağ alttan yeni destek kişisi ekle.'),
      ],
    ),
  };

  /// Bir modülün varsayılan kısa sesli anlatım metnini döndürür.
  static String getDefaultSpeechText(String moduleKey) {
    final info = guides[moduleKey];
    if (info == null) return '';
    return '${info.title}. ${info.steps.map((s) => s.text).join(' ')}';
  }

  /// Sayfa açılışında otomatik olarak rehberi gösterir (her girişte).
  /// Ayrıca panelden eklenen sayfa seslerini arka planda sessizce günceller (otomatik konuşmaz!).
  static void showOnScreenOpen(BuildContext context, String moduleKey) {
    if (_isTestEnvironment && !forceAutoShowInTests) return;
    PageVoiceService.instance.syncVoices();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!context.mounted) return;
      show(context, moduleKey);
    });
  }

  /// Rehber penceresini açar (`i` butonuna basıldığında veya sayfa ilk açıldığında).
  static Future<void> show(BuildContext context, String moduleKey) async {
    final info = guides[moduleKey];
    if (info == null || !context.mounted) return;

    await showDialog<void>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 16, 18),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Üst Satır: Emoji + Başlık + Çarpı (×) Butonu
                Row(
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(
                        color: info.accentColor.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Center(
                        child: Text(info.emoji, style: const TextStyle(fontSize: 22)),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        info.title,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Kapat',
                      style: IconButton.styleFrom(
                        backgroundColor: const Color(0xFFF1F5F9),
                        foregroundColor: const Color(0xFF334155),
                      ),
                      icon: const Icon(Icons.close_rounded, size: 22),
                      onPressed: () {
                        PageVoiceService.instance.stop();
                        TtsService().stop();
                        Navigator.pop(ctx);
                      },
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // Kısa, Az Yazılı Maddeler
                ...info.steps.map(
                  (step) => Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    decoration: BoxDecoration(
                      color: const Color(0xFFF8FAFC),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFE2E8F0)),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        Text(step.emoji, style: const TextStyle(fontSize: 22)),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            step.text,
                            style: const TextStyle(
                              fontSize: 14.5,
                              fontWeight: FontWeight.w600,
                              color: Color(0xFF1E293B),
                              height: 1.3,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                const SizedBox(height: 6),

                // Alt Satır: Sesli Dinle (Panelden eklenen ses veya kısa anlatım) + Anladım
                Row(
                  children: [
                    AnimatedBuilder(
                      animation: PageVoiceService.instance,
                      builder: (context, _) {
                        final isPlaying = PageVoiceService.instance.isPlaying(moduleKey);
                        return OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            backgroundColor: isPlaying ? info.accentColor.withValues(alpha: 0.12) : null,
                            foregroundColor: info.accentColor,
                            side: BorderSide(color: info.accentColor.withValues(alpha: 0.45)),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          ),
                          icon: Icon(
                            isPlaying ? Icons.stop_rounded : Icons.volume_up_rounded,
                            size: 19,
                          ),
                          label: Text(
                            isPlaying ? 'Durdur' : 'Dinle',
                            style: const TextStyle(fontWeight: FontWeight.bold),
                          ),
                          onPressed: () {
                            PageVoiceService.instance.playOrToggle(
                              moduleKey,
                              fallbackText: getDefaultSpeechText(moduleKey),
                            );
                          },
                        );
                      },
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: info.accentColor,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                          padding: const EdgeInsets.symmetric(vertical: 11),
                        ),
                        onPressed: () {
                          PageVoiceService.instance.stop();
                          TtsService().stop();
                          Navigator.pop(ctx);
                        },
                        child: const Text(
                          'Anladım',
                          style: TextStyle(fontWeight: FontWeight.bold, fontSize: 15),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Her sayfanın üst çubuğunda (AppBar) duran isteğe bağlı Sesli Dinle (🔊) + Nasıl Kullanılır (ⓘ) butonları.
/// Zorunlu değildir — kullanıcı duymak istediğinde 🔊 ikonuna, unuttuğunda ⓘ ikonuna basar.
class ModuleGuideInfoButton extends StatelessWidget {
  final String moduleKey;
  final Color? color;
  final bool showVoiceButton;

  const ModuleGuideInfoButton({
    super.key,
    required this.moduleKey,
    this.color,
    this.showVoiceButton = true,
  });

  @override
  Widget build(BuildContext context) {
    final accent = color ??
        ModuleGuideHelper.guides[moduleKey]?.accentColor ??
        const Color(0xFF2563EB);

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (showVoiceButton)
          AnimatedBuilder(
            animation: PageVoiceService.instance,
            builder: (context, _) {
              final voiceSvc = PageVoiceService.instance;
              final cfg = voiceSvc.getConfig(moduleKey);
              if (cfg != null && !cfg.enabled) {
                return const SizedBox.shrink();
              }
              final isPlaying = voiceSvc.isPlaying(moduleKey);
              return IconButton(
                tooltip: isPlaying ? 'Sesi Durdur' : 'Sesli Dinle',
                padding: const EdgeInsets.all(3),
                constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
                visualDensity: VisualDensity.compact,
                icon: Container(
                  width: 30,
                  height: 30,
                  decoration: BoxDecoration(
                    color: isPlaying ? accent : accent.withValues(alpha: 0.12),
                    shape: BoxShape.circle,
                    border: Border.all(color: accent.withValues(alpha: 0.4), width: 1.2),
                  ),
                  child: Icon(
                    isPlaying ? Icons.stop_rounded : Icons.volume_up_rounded,
                    color: isPlaying ? Colors.white : accent,
                    size: 18,
                  ),
                ),
                onPressed: () {
                  voiceSvc.playOrToggle(
                    moduleKey,
                    fallbackText: ModuleGuideHelper.getDefaultSpeechText(moduleKey),
                  );
                },
              );
            },
          ),
        IconButton(
          tooltip: 'Nasıl Kullanılır?',
          padding: const EdgeInsets.all(3),
          constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
          visualDensity: VisualDensity.compact,
          icon: Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              color: accent.withValues(alpha: 0.12),
              shape: BoxShape.circle,
              border: Border.all(color: accent.withValues(alpha: 0.35), width: 1.2),
            ),
            child: Icon(
              Icons.info_outline_rounded,
              color: accent,
              size: 19,
            ),
          ),
          onPressed: () => ModuleGuideHelper.show(context, moduleKey),
        ),
      ],
    );
  }
}
