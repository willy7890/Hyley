import 'package:flutter/material.dart';
import 'package:court_api/court_api.dart';

const apiBase = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:8000/api/v1');

void main() => runApp(const ClientApp());

class ClientApp extends StatefulWidget {
  const ClientApp({super.key});
  @override State<ClientApp> createState() => _ClientAppState();
}
class _ClientAppState extends State<ClientApp> {
  final api = CourtApiClient(baseUrl: apiBase);
  bool dark = false; Map<String, dynamic>? me; bool loading = true;
  @override void initState() { super.initState(); _bootstrap(); }
  Future<void> _bootstrap() async {
    try { final token = await api.getAccessToken(); if (token != null) me = await api.me(); } catch (_) { await api.clearTokens(); me = null; }
    if (mounted) setState(() => loading = false);
  }
  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Law Suit - Client',
      debugShowCheckedModeBanner: false,
      theme: buildCourtTheme(dark: false),
      darkTheme: buildCourtTheme(dark: true),
      themeMode: dark ? ThemeMode.dark : ThemeMode.light,
      home: loading ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : me == null ? LoginScreen(api: api, onLoggedIn: (m) => setState(() => me = m))
          : HomeShell(api: api, me: me!, onLogout: () => setState(() => me = null), onToggleTheme: () => setState(() => dark = !dark), dark: dark),
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api, required this.onLoggedIn});
  final CourtApiClient api; final void Function(Map<String, dynamic>) onLoggedIn;
  @override State<LoginScreen> createState() => _LoginScreenState();
}
class _LoginScreenState extends State<LoginScreen> {
  final crn = TextEditingController(); final otp = TextEditingController(); final pin = TextEditingController();
  bool otpSent = false; bool busy = false; String? error; String? msg;

  Future<void> _requestOtp() async {
    setState(() { busy = true; error = null; msg = null; });
    try { final res = await widget.api.requestOtp(destination: crn.text.trim(), purpose: 'login'); msg = res['dev_code'] != null ? 'OTP sent. Dev code: ${res['dev_code']}' : 'OTP sent to your registered contact.'; otpSent = true; }
    catch (e) { error = e.toString(); } finally { if (mounted) setState(() => busy = false); }
  }
  Future<void> _verify() async {
    setState(() { busy = true; error = null; });
    try { await widget.api.clientLogin(crn: crn.text.trim(), otp: otp.text.trim(), pin: pin.text.trim().isEmpty ? null : pin.text.trim(), platform: 'client_android'); final me = await widget.api.me(); widget.onLoggedIn(me); }
    catch (e) { error = e.toString(); } finally { if (mounted) setState(() => busy = false); }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(body: SafeArea(child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(24), child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 420), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Icon(Icons.balance, size: 52, color: CourtColors.green),
      const SizedBox(height: 16),
      Text('Law Suit', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 6), const Text('Client Portal', style: TextStyle(color: CourtColors.textSecondary)),
      const SizedBox(height: 28),
      if (error != null) Container(padding: const EdgeInsets.all(12), margin: const EdgeInsets.only(bottom: 12), decoration: BoxDecoration(color: const Color(0xFFFEE2E2), borderRadius: BorderRadius.circular(10)), child: Text(error!, style: const TextStyle(color: Color(0xFFB91C1C)))),
      if (msg != null) Container(padding: const EdgeInsets.all(12), margin: const EdgeInsets.only(bottom: 12), decoration: BoxDecoration(color: const Color(0xFFDCFCE7), borderRadius: BorderRadius.circular(10)), child: Text(msg!, style: const TextStyle(color: Color(0xFF166534)))),
      TextField(controller: crn, decoration: const InputDecoration(labelText: 'Client CRN')),
      const SizedBox(height: 12),
      if (!otpSent) ElevatedButton(onPressed: busy ? null : _requestOtp, child: Text(busy ? 'Sending OTP...' : 'Send OTP'))
      else ...[
        TextField(controller: otp, decoration: const InputDecoration(labelText: 'OTP code')),
        const SizedBox(height: 12),
        TextField(controller: pin, obscureText: true, decoration: const InputDecoration(labelText: 'PIN (optional)')),
        const SizedBox(height: 20),
        ElevatedButton(onPressed: busy ? null : _verify, child: Text(busy ? 'Verifying...' : 'Verify & sign in')),
        TextButton(onPressed: () => setState(() => otpSent = false), child: const Text('Request new OTP')),
      ],
      const SizedBox(height: 16),
      const Text('CRN + OTP access. You only see information authorized for you.', textAlign: TextAlign.center, style: TextStyle(color: CourtColors.textSecondary, fontSize: 12)),
    ]))))));
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.api, required this.me, required this.onLogout, required this.onToggleTheme, required this.dark});
  final CourtApiClient api; final Map<String, dynamic> me; final VoidCallback onLogout; final VoidCallback onToggleTheme; final bool dark;
  @override State<HomeShell> createState() => _HomeShellState();
}
class _HomeShellState extends State<HomeShell> {
  int index = 0;
  @override
  Widget build(BuildContext context) {
    final pages = [
      DashboardScreen(api: widget.api),
      MyCasesScreen(api: widget.api),
      MessagesScreen(api: widget.api),
      MoreScreen(api: widget.api, me: widget.me, onLogout: () async { await widget.api.logout(); widget.onLogout(); }, onToggleTheme: widget.onToggleTheme, dark: widget.dark),
    ];
    return Scaffold(
      appBar: AppBar(title: const Text('Law Suit'), actions: [
        IconButton(onPressed: widget.onToggleTheme, icon: Icon(widget.dark ? Icons.light_mode : Icons.dark_mode)),
        IconButton(onPressed: () async { await widget.api.logout(); widget.onLogout(); }, icon: const Icon(Icons.logout)),
      ]),
      body: pages[index],
      bottomNavigationBar: NavigationBar(selectedIndex: index, onDestinationSelected: (i) => setState(() => index = i), destinations: const [
        NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Home'),
        NavigationDestination(icon: Icon(Icons.work_outline), selectedIcon: Icon(Icons.work), label: 'My Cases'),
        NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble), label: 'Messages'),
        NavigationDestination(icon: Icon(Icons.menu), label: 'More'),
      ]),
    );
  }
}

class DashboardScreen extends StatefulWidget { const DashboardScreen({super.key, required this.api}); final CourtApiClient api; @override State<DashboardScreen> createState() => _DashboardScreenState(); }
class _DashboardScreenState extends State<DashboardScreen> {
  List<dynamic> cases = []; String? error;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { cases = await widget.api.get('/clients/me/cases') as List<dynamic>; } catch (e) { error = e.toString(); } if (mounted) setState(() {}); }
  @override Widget build(BuildContext context) {
    return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(16), children: [
      Text('Welcome', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 4), const Text('A clear view of your cases and updates.', style: TextStyle(color: CourtColors.textSecondary)),
      const SizedBox(height: 16),
      if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)),
      Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const Icon(Icons.work, color: CourtColors.green), const SizedBox(height: 8), Text('${cases.length}', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold)), const Text('My cases', style: TextStyle(color: CourtColors.textSecondary))]))),
      const SizedBox(height: 12),
      Text('Recent cases', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
      const SizedBox(height: 8),
      ...cases.take(5).map((c) => Card(child: ListTile(leading: const Icon(Icons.folder_open, color: CourtColors.green), title: Text(c['title'] ?? ''), subtitle: Text(c['case_number'] ?? ''), trailing: _badge(c['status'] ?? '')))),
      if (cases.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('No cases linked to your account.'))),
    ]));
  }
}

class MyCasesScreen extends StatefulWidget { const MyCasesScreen({super.key, required this.api}); final CourtApiClient api; @override State<MyCasesScreen> createState() => _MyCasesScreenState(); }
class _MyCasesScreenState extends State<MyCasesScreen> {
  List<dynamic> cases = []; String? error; Map<String, dynamic>? tracker;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { cases = await widget.api.get('/clients/me/cases') as List<dynamic>; } catch (e) { error = e.toString(); } if (mounted) setState(() {}); }
  Future<void> _openTracker(String id) async { try { tracker = await widget.api.get('/cases/$id/tracker') as Map<String, dynamic>; error = null; } catch (e) { error = e.toString(); } setState(() {}); }
  @override Widget build(BuildContext context) {
    return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(16), children: [
      Text('My Cases', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 8),
      if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)),
      ...cases.map((c) => Card(child: ListTile(leading: const Icon(Icons.work, color: CourtColors.green), title: Text(c['title'] ?? ''), subtitle: Text('${c['case_number'] ?? ''} • ${c['status'] ?? ''}'), trailing: const Icon(Icons.chevron_right), onTap: () => _openTracker(c['id'].toString())))),
      if (tracker != null) ...[
        const SizedBox(height: 16),
        Text('Case tracker: ${tracker!['title'] ?? ''}', style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        ...(((tracker!['updates'] as List?) ?? []).map((u) => Card(child: ListTile(title: Text((u['title'] ?? 'Update').toString()), subtitle: Text((u['content'] ?? '').toString()))))),
        if (((tracker!['updates'] as List?) ?? []).isEmpty) const Card(child: Padding(padding: EdgeInsets.all(16), child: Text('No published updates yet.'))),
      ],
      if (cases.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('No cases found.'))),
    ]));
  }
}

class MessagesScreen extends StatefulWidget { const MessagesScreen({super.key, required this.api}); final CourtApiClient api; @override State<MessagesScreen> createState() => _MessagesScreenState(); }
class _MessagesScreenState extends State<MessagesScreen> {
  final threadCtrl = TextEditingController(); final msgCtrl = TextEditingController(); List<dynamic> messages = []; String? error;
  Future<void> _load() async { if (threadCtrl.text.trim().isEmpty) return; try { messages = await widget.api.get('/collaboration/chat/threads/${threadCtrl.text.trim()}/messages') as List<dynamic>; error = null; } catch (e) { error = e.toString(); } setState(() {}); }
  Future<void> _send() async { if (msgCtrl.text.trim().isEmpty) return; try { final res = await widget.api.post('/collaboration/chat/messages', {'thread_id': threadCtrl.text.trim().isEmpty ? null : threadCtrl.text.trim(), 'content': msgCtrl.text.trim(), 'visibility': 'published'}) as Map<String, dynamic>; threadCtrl.text = (res['thread_id'] ?? threadCtrl.text).toString(); msgCtrl.clear(); await _load(); } catch (e) { setState(() => error = e.toString()); } }
  @override Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(16), children: [
      Text('Messages', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 8),
      TextField(controller: threadCtrl, decoration: InputDecoration(labelText: 'Thread ID', suffixIcon: IconButton(icon: const Icon(Icons.refresh), onPressed: _load))),
      const SizedBox(height: 8), if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)),
      ...messages.map((m) => Card(child: Padding(padding: const EdgeInsets.all(12), child: Text((m['content'] ?? '').toString())))),
      const SizedBox(height: 12),
      TextField(controller: msgCtrl, decoration: const InputDecoration(labelText: 'Message')),
      const SizedBox(height: 8), ElevatedButton(onPressed: _send, child: const Text('Send')),
    ]);
  }
}

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key, required this.api, required this.me, required this.onLogout, required this.onToggleTheme, required this.dark});
  final CourtApiClient api; final Map<String, dynamic> me; final VoidCallback onLogout; final VoidCallback onToggleTheme; final bool dark;
  @override Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(16), children: [
      Text('More', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 12),
      Card(child: ListTile(leading: const Icon(Icons.person, color: CourtColors.green), title: Text((me['full_name'] ?? '').toString()), subtitle: Text((me['email'] ?? '').toString()))),
      Card(child: ListTile(leading: Icon(dark ? Icons.light_mode : Icons.dark_mode, color: CourtColors.green), title: const Text('Toggle theme'), onTap: onToggleTheme)),
      Card(child: ListTile(leading: const Icon(Icons.receipt_long, color: CourtColors.green), title: const Text('Invoices'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SimpleListScreen(title: 'Invoices', loader: () async { final r = await api.get('/finance/invoices') as Map<String, dynamic>; return (r['items'] as List?) ?? []; }, mapper: (i) => ListTile(title: Text(i['number'] ?? ''), subtitle: Text('${i['amount']} ${i['currency'] ?? ''}'), trailing: _badge(i['status'] ?? '')) }))))),
      Card(child: ListTile(leading: const Icon(Icons.event, color: CourtColors.green), title: const Text('Meetings'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SimpleListScreen(title: 'Meetings', loader: () async => await api.get('/collaboration/meetings') as List<dynamic>, mapper: (i) => ListTile(title: Text(i['title'] ?? ''), subtitle: Text((i['starts_at'] ?? '').toString())) }))))),
      Card(child: ListTile(leading: const Icon(Icons.notifications, color: CourtColors.green), title: const Text('Notifications'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SimpleListScreen(title: 'Notifications', loader: () async => await api.get('/collaboration/notifications') as List<dynamic>, mapper: (i) => ListTile(title: Text(i['title'] ?? ''), subtitle: Text(i['body'] ?? '')) }))))),
      Card(child: ListTile(leading: const Icon(Icons.description, color: CourtColors.green), title: const Text('Documents'), subtitle: const Text('Authorized documents only'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SimpleListScreen(title: 'Documents', loader: () async { final r = await api.get('/collaboration/documents') as Map<String, dynamic>; return (r['items'] as List?) ?? []; }, mapper: (i) => ListTile(title: Text(i['title'] ?? ''), subtitle: Text((i['visibility'] ?? '').toString())) }))))),
      Card(child: ListTile(leading: const Icon(Icons.support_agent, color: CourtColors.green), title: const Text('Support'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SupportScreen(api: api))))),
      const SizedBox(height: 8),
      ElevatedButton.icon(onPressed: onLogout, icon: const Icon(Icons.logout), label: const Text('Sign out'), style: ElevatedButton.styleFrom(backgroundColor: CourtColors.danger)),
      const SizedBox(height: 12),
      const Text('Your same account works on web and Android. Confidential internal notes are never shown.', style: TextStyle(color: CourtColors.textSecondary, fontSize: 12)),
    ]);
  }
}

class SimpleListScreen extends StatefulWidget {
  const SimpleListScreen({super.key, required this.title, required this.loader, required this.mapper});
  final String title; final Future<List<dynamic>> Function() loader; final Widget Function(dynamic item) mapper;
  @override State<SimpleListScreen> createState() => _SimpleListScreenState();
}
class _SimpleListScreenState extends State<SimpleListScreen> {
  List<dynamic> items = []; String? error; bool loading = true;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { setState(() { loading = true; error = null; }); try { items = await widget.loader(); } catch (e) { error = e.toString(); } if (mounted) setState(() => loading = false); }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: Text(widget.title)), body: loading ? const Center(child: CircularProgressIndicator()) : ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)), ...items.map((i) => Card(child: widget.mapper(i))), if (items.isEmpty && error == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('Nothing to show.')))]));
}

class SupportScreen extends StatefulWidget { const SupportScreen({super.key, required this.api}); final CourtApiClient api; @override State<SupportScreen> createState() => _SupportScreenState(); }
class _SupportScreenState extends State<SupportScreen> {
  List<dynamic> items = []; String? error; final subject = TextEditingController(); final desc = TextEditingController();
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { items = await widget.api.get('/support/tickets') as List<dynamic>; } catch (e) { error = e.toString(); } setState(() {}); }
  Future<void> _create() async { try { await widget.api.post('/support/tickets', {'subject': subject.text, 'category': 'client', 'priority': 'Medium', 'description': desc.text}); subject.clear(); desc.clear(); await _load(); } catch (e) { setState(() => error = e.toString()); } }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Support')), body: ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!), TextField(controller: subject, decoration: const InputDecoration(labelText: 'Subject')), const SizedBox(height: 8), TextField(controller: desc, decoration: const InputDecoration(labelText: 'Description')), const SizedBox(height: 8), ElevatedButton(onPressed: _create, child: const Text('Submit ticket')), const SizedBox(height: 16), ...items.map((t) => Card(child: ListTile(title: Text(t['subject'] ?? ''), trailing: _badge(t['status'] ?? ''))))]));
}

Widget _badge(String status) {
  final s = status.toLowerCase();
  final color = (s.contains('active') || s.contains('open') || s.contains('paid') || s.contains('approved')) ? CourtColors.green : (s.contains('reject') || s.contains('overdue') ? CourtColors.danger : CourtColors.textSecondary);
  return Text(status, style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 12));
}
