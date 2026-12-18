import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiException implements Exception {
  final int status;
  final String message;
  ApiException(this.status, this.message);
  @override
  String toString() => message;
}

class CourtApiClient {
  CourtApiClient({required this.baseUrl});
  final String baseUrl; // e.g. http://10.0.2.2:8000/api/v1

  static const _accessKey = 'court_access_token';
  static const _refreshKey = 'court_refresh_token';

  Future<String?> getAccessToken() async => (await SharedPreferences.getInstance()).getString(_accessKey);
  Future<String?> getRefreshToken() async => (await SharedPreferences.getInstance()).getString(_refreshKey);

  Future<void> saveTokens(String access, String refresh) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_accessKey, access);
    await prefs.setString(_refreshKey, refresh);
  }

  Future<void> clearTokens() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_accessKey);
    await prefs.remove(_refreshKey);
  }

  Future<Map<String, String>> _headers() async {
    final token = await getAccessToken();
    return {
      'Content-Type': 'application/json',
      if (token != null) 'Authorization': 'Bearer $token',
    };
  }

  Future<dynamic> get(String path) async => _request('GET', path);
  Future<dynamic> post(String path, [Map<String, dynamic>? body]) async => _request('POST', path, body: body);

  Future<dynamic> _request(String method, String path, {Map<String, dynamic>? body, bool retry = true}) async {
    final uri = Uri.parse('$baseUrl$path');
    final headers = await _headers();
    http.Response response;
    final encoded = body == null ? null : jsonEncode(body);
    if (method == 'POST') {
      response = await http.post(uri, headers: headers, body: encoded);
    } else {
      response = await http.get(uri, headers: headers);
    }
    if (response.statusCode == 401 && retry) {
      final refreshed = await _tryRefresh();
      if (refreshed) return _request(method, path, body: body, retry: false);
      await clearTokens();
    }
    if (response.statusCode == 204) return null;
    final decoded = response.body.isEmpty ? null : jsonDecode(response.body);
    if (response.statusCode >= 200 && response.statusCode < 300) return decoded;
    final message = decoded is Map && decoded['detail'] != null ? decoded['detail'].toString() : 'Request failed (${response.statusCode})';
    throw ApiException(response.statusCode, message);
  }

  Future<bool> _tryRefresh() async {
    final refresh = await getRefreshToken();
    if (refresh == null) return false;
    final response = await http.post(Uri.parse('$baseUrl/auth/refresh'),
        headers: {'Content-Type': 'application/json'}, body: jsonEncode({'refresh_token': refresh}));
    if (response.statusCode != 200) return false;
    final data = jsonDecode(response.body) as Map<String, dynamic>;
    await saveTokens(data['access_token'] as String, data['refresh_token'] as String);
    return true;
  }

  Future<Map<String, dynamic>> login({required String email, required String password, required String platform}) async {
    final data = await post('/auth/login', {'email': email, 'password': password, 'platform': platform}) as Map<String, dynamic>;
    await saveTokens(data['access_token'] as String, data['refresh_token'] as String);
    return data;
  }

  Future<Map<String, dynamic>> requestOtp({required String destination, String purpose = 'login'}) async {
    return await post('/auth/otp/request', {'destination': destination, 'purpose': purpose}) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> clientLogin({required String crn, required String otp, String? pin, String platform = 'client_android'}) async {
    final body = <String, dynamic>{'crn': crn, 'otp': otp, 'platform': platform};
    if (pin != null && pin.isNotEmpty) body['pin'] = pin;
    final data = await post('/auth/client/login', body) as Map<String, dynamic>;
    await saveTokens(data['access_token'] as String, data['refresh_token'] as String);
    return data;
  }

  Future<Map<String, dynamic>> me() async => await get('/auth/me') as Map<String, dynamic>;
  Future<void> logout() async {
    try { await post('/auth/logout', {}); } catch (_) {}
    await clearTokens();
  }
}
