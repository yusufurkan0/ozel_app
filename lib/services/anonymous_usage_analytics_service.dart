import 'dart:convert';
import 'dart:math';
import 'package:shared_preferences/shared_preferences.dart';
import 'teacher_sync_service.dart';

/// KVKK ve Akademik Makale Uyumlu Anonim Modül Kullanım Analizi Servisi.
/// Hiçbir kişisel veri (ad, soyad, telefon vb.) tutmaz; her cihaza yalnızca
/// sayısal/anonim bir katılımcı kodu (örn. K-1042) atar ve uygulamadaki
/// 12 modülde geçirilen süreyi (saniye) ve giriş sayısını (frekans) kaydeder.
class AnonymousUsageAnalyticsService {
  AnonymousUsageAnalyticsService._();
  static final AnonymousUsageAnalyticsService instance =
      AnonymousUsageAnalyticsService._();

  static const String _participantIdKey = 'anon_research_participant_id_v1';
  static const String _localUsageMapKey = 'anon_research_usage_map_v1';
  static const String _firstSeenKey = 'anon_research_first_seen_v1';

  static const Map<String, Map<String, String>> moduleMeta = {
    'calendar': {'title': 'Takvim', 'icon': '📅'},
    'timer': {'title': 'Kronometre', 'icon': '⏱️'},
    'tasks': {'title': 'Görev Listesi', 'icon': '🎯'},
    'self_eval': {'title': 'Kendini Değerlendirme', 'icon': '📝'},
    'cash_ledger': {'title': 'Nakit Para Defteri', 'icon': '💰'},
    'card_budget': {'title': 'Kredi Kartı Defteri', 'icon': '💳'},
    'lost_sos': {'title': 'Kaybolma (SOS)', 'icon': '🆘'},
    'disaster': {'title': 'Afet ve Acil Durum', 'icon': '🚨'},
    'free_time': {'title': 'Serbest Zaman Planı', 'icon': '🎭'},
    'kitchen': {'title': 'Mutfak (Lezzet +1)', 'icon': '🍳'},
    'games_stories': {'title': 'Oyun ve Sosyal Öyküler', 'icon': '🎮'},
    'support_contacts': {'title': 'Destek Kişilerim', 'icon': '📞'},
  };

  /// Cihaza özel isimsiz (anonim) katılımcı numarasını döndürür (Örn: "Katılımcı #1042")
  Future<String> getOrCreateAnonymousParticipantId() async {
    final prefs = await SharedPreferences.getInstance();
    String? pid = prefs.getString(_participantIdKey);
    if (pid == null || pid.isEmpty) {
      final rnd = Random().nextInt(9000) + 1000;
      pid = 'K-$rnd';
      await prefs.setString(_participantIdKey, pid);
      await prefs.setString(_firstSeenKey, DateTime.now().toIso8601String());
    }
    return pid;
  }

  /// Öğrenci bir modüle girip çıktığında kaç saniye kaldığını kaydeder ve
  /// arka planda yönetim panelindeki "Anket & Kullanım Analizi" bölümüne gönderir.
  Future<void> recordModuleSession({
    required String moduleKey,
    required int durationSeconds,
  }) async {
    final cleanSec = durationSeconds < 1 ? 1 : durationSeconds;
    try {
      final prefs = await SharedPreferences.getInstance();
      final pid = await getOrCreateAnonymousParticipantId();
      final firstSeen =
          prefs.getString(_firstSeenKey) ?? DateTime.now().toIso8601String();

      Map<String, dynamic> localStats = {};
      final raw = prefs.getString(_localUsageMapKey);
      if (raw != null && raw.isNotEmpty) {
        try {
          localStats = Map<String, dynamic>.from(jsonDecode(raw) as Map);
        } catch (_) {}
      }

      final modEntry = (localStats[moduleKey] is Map)
          ? Map<String, dynamic>.from(localStats[moduleKey] as Map)
          : <String, dynamic>{'entries': 0, 'totalSeconds': 0};

      modEntry['entries'] = ((modEntry['entries'] as num?)?.toInt() ?? 0) + 1;
      modEntry['totalSeconds'] =
          ((modEntry['totalSeconds'] as num?)?.toInt() ?? 0) + cleanSec;
      modEntry['lastVisitedAt'] = DateTime.now().toIso8601String();
      localStats[moduleKey] = modEntry;

      await prefs.setString(_localUsageMapKey, jsonEncode(localStats));

      // Arka planda buluttaki `usageAnalytics` modülünü güncelle
      _syncParticipantToCloud(
        participantId: pid,
        firstSeen: firstSeen,
        modulesMap: localStats,
      );
    } catch (_) {}
  }

  Future<void> _syncParticipantToCloud({
    required String participantId,
    required String firstSeen,
    required Map<String, dynamic> modulesMap,
  }) async {
    try {
      final remote =
          await TeacherSyncService.instance.fetchAppModule('usageAnalytics');
      Map<String, dynamic> payload = {
        'participants': <String, dynamic>{},
        'updatedAt': DateTime.now().toIso8601String(),
      };
      if (remote is Map) {
        payload = Map<String, dynamic>.from(remote);
      }
      final participants = (payload['participants'] is Map)
          ? Map<String, dynamic>.from(payload['participants'] as Map)
          : <String, dynamic>{};

      int totalSec = 0;
      int totalEntries = 0;
      String topModKey = '';
      int topModSec = -1;

      modulesMap.forEach((k, v) {
        if (v is Map) {
          final s = (v['totalSeconds'] as num?)?.toInt() ?? 0;
          final e = (v['entries'] as num?)?.toInt() ?? 0;
          totalSec += s;
          totalEntries += e;
          if (s > topModSec) {
            topModSec = s;
            topModKey = k;
          }
        }
      });

      participants[participantId] = {
        'participantId': participantId,
        'firstSeen': firstSeen,
        'lastActive': DateTime.now().toIso8601String(),
        'totalSeconds': totalSec,
        'totalEntries': totalEntries,
        'topModuleKey': topModKey,
        'modules': modulesMap,
      };

      payload['participants'] = participants;
      payload['updatedAt'] = DateTime.now().toIso8601String();

      await TeacherSyncService.instance.saveAppModule('usageAnalytics', payload);
    } catch (_) {}
  }
}
