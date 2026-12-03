import 'dart:convert';
import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'teacher_sync_service.dart';
import 'tts_service.dart';

/// Tek bir sayfa için panelden yönetilebilen isteğe bağlı sesli anlatım kaydı.
class PageVoiceConfig {
  final String moduleKey;
  final String? audioDataUrl; // data:audio/...;base64,... (Firestore + yerel uyumlu)
  final String? audioUrl;     // /uploads/voices/... veya https://...
  final String? fileName;
  final String? customText;
  final bool enabled;

  const PageVoiceConfig({
    required this.moduleKey,
    this.audioDataUrl,
    this.audioUrl,
    this.fileName,
    this.customText,
    this.enabled = true,
  });

  bool get hasCustomAudio =>
      (audioDataUrl != null && audioDataUrl!.trim().isNotEmpty) ||
      (audioUrl != null && audioUrl!.trim().isNotEmpty);

  Map<String, dynamic> toJson() => {
        'moduleKey': moduleKey,
        'audioDataUrl': audioDataUrl,
        'audioUrl': audioUrl,
        'fileName': fileName,
        'customText': customText,
        'enabled': enabled,
      };

  factory PageVoiceConfig.fromJson(String key, Map<String, dynamic> json) {
    return PageVoiceConfig(
      moduleKey: key,
      audioDataUrl: json['audioDataUrl']?.toString(),
      audioUrl: json['audioUrl']?.toString(),
      fileName: json['fileName']?.toString(),
      customText: json['customText']?.toString(),
      enabled: json['enabled'] != false,
    );
  }
}

/// Her sayfanın isteğe bağlı sesli anlatımını (Admin Panelden yüklenen özel ses
/// veya isteğe bağlı kısa okuma) yöneten merkezi servis.
/// Sayfa açıldığında ASLA kendiliğinden konuşmaz; sadece kullanıcı ses ikonuna bastığında çalar.
class PageVoiceService extends ChangeNotifier {
  static final PageVoiceService instance = PageVoiceService._();
  PageVoiceService._();

  static const String _cacheKey = 'page_voices_cache_v1';

  final Map<String, PageVoiceConfig> _voices = {};
  AudioPlayer? _player;
  String? _playingModuleKey;
  bool _isSyncing = false;
  DateTime? _lastSyncAt;

  String? get playingModuleKey => _playingModuleKey;
  bool isPlaying(String moduleKey) => _playingModuleKey == moduleKey;
  PageVoiceConfig? getConfig(String moduleKey) => _voices[moduleKey];
  bool hasCustomVoice(String moduleKey) => _voices[moduleKey]?.hasCustomAudio == true;

  /// Önbellekten yükle ve arka planda panelden / Firebase'den güncel sayfa seslerini çek.
  Future<void> syncVoices({bool force = false}) async {
    if (_isSyncing) return;
    if (!force && _lastSyncAt != null && DateTime.now().difference(_lastSyncAt!).inSeconds < 15) {
      return;
    }
    _isSyncing = true;

    try {
      // 1. Yerel önbellekten hemen yükle
      final prefs = await SharedPreferences.getInstance();
      final cachedStr = prefs.getString(_cacheKey);
      if (cachedStr != null && cachedStr.isNotEmpty) {
        _applyRawMap(jsonDecode(cachedStr));
      }

      // 2. Panel / Firebase'den güncel sesleri çek
      final remote = await TeacherSyncService.instance.fetchAppModule('pageVoices');
      if (remote is Map) {
        _applyRawMap(remote);
        await prefs.setString(_cacheKey, jsonEncode(remote));
      }
      _lastSyncAt = DateTime.now();
    } catch (e) {
      debugPrint('PageVoiceService sync uyarısı: $e');
    } finally {
      _isSyncing = false;
      notifyListeners();
    }
  }

  void _applyRawMap(dynamic raw) {
    if (raw is! Map) return;
    raw.forEach((k, v) {
      if (v is Map) {
        final key = k.toString();
        _voices[key] = PageVoiceConfig.fromJson(key, Map<String, dynamic>.from(v));
      }
    });
  }

  /// Testler veya manuel güncelleme için doğrudan yapılandırma atar.
  void setVoiceForTesting(PageVoiceConfig config) {
    _voices[config.moduleKey] = config;
    notifyListeners();
  }

  /// Kullanıcı üst çubuktaki ses (🔊) ikonuna bastığında çalışır:
  /// - Zaten çalıyorsa durdurur.
  /// - Panelden eklenen özel ses varsa doğrudan onu çalar.
  /// - Panelden ses eklenmemişse (isteğe bağlı) kısa metni okur.
  Future<void> playOrToggle(String moduleKey, {String? fallbackText}) async {
    if (_playingModuleKey == moduleKey) {
      await stop();
      return;
    }

    await stop();

    // Panelde yeni ses eklendiyse anında çekmeye çalış (ekranı kilitlemeden kısa timeout)
    await syncVoices();

    final cfg = _voices[moduleKey];
    if (cfg != null && !cfg.enabled) {
      return;
    }

    _playingModuleKey = moduleKey;
    notifyListeners();

    // 1) Panelden eklenmiş özel ses varsa (Base64 data URL veya HTTP URL) onu çal!
    if (cfg != null && cfg.hasCustomAudio) {
      final played = await _playCustomAudio(cfg);
      if (played) return;
    }

    // 2) Panelden ses eklenmediyse (zorunlu değil) özel metni veya kısa rehber metnini oku
    final textToSpeak = (cfg?.customText != null && cfg!.customText!.trim().isNotEmpty)
        ? cfg.customText!.trim()
        : (fallbackText ?? '').trim();

    if (textToSpeak.isNotEmpty) {
      await TtsService().speak(textToSpeak);
      // TTS bitince ikonu normale döndürmek için kısa takip
      Future.delayed(Duration(milliseconds: (textToSpeak.length * 75).clamp(2500, 14000)), () {
        if (_playingModuleKey == moduleKey) {
          _playingModuleKey = null;
          notifyListeners();
        }
      });
    } else {
      _playingModuleKey = null;
      notifyListeners();
    }
  }

  Future<bool> _playCustomAudio(PageVoiceConfig cfg) async {
    try {
      _player ??= AudioPlayer();
      await _player!.stop();
      await _player!.setReleaseMode(ReleaseMode.release);
      await _player!.setVolume(1.0);

      _player!.onPlayerComplete.listen((_) {
        if (_playingModuleKey == cfg.moduleKey) {
          _playingModuleKey = null;
          notifyListeners();
        }
      });

      final dataUrl = cfg.audioDataUrl?.trim() ?? '';
      if (dataUrl.startsWith('data:audio') && dataUrl.contains(',')) {
        final base64Part = dataUrl.substring(dataUrl.indexOf(',') + 1);
        final bytes = base64Decode(base64Part);
        await _player!.play(BytesSource(bytes));
        return true;
      }

      final rawUrl = cfg.audioUrl?.trim() ?? '';
      if (rawUrl.isNotEmpty) {
        String resolvedUrl = rawUrl;
        if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
          final base = await TeacherSyncService.instance.getBaseUrl();
          resolvedUrl = rawUrl.startsWith('/') ? '$base$rawUrl' : '$base/$rawUrl';
        }
        await _player!.play(UrlSource(resolvedUrl));
        return true;
      }
    } catch (e) {
      debugPrint('PageVoiceService özel ses çalma hatası: $e');
    }
    return false;
  }

  Future<void> stop() async {
    _playingModuleKey = null;
    try {
      await _player?.stop();
    } catch (_) {}
    try {
      await TtsService().stop();
    } catch (_) {}
    notifyListeners();
  }
}

