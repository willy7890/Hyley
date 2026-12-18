import 'package:flutter/material.dart';
import 'package:court_api/court_api.dart';

const apiBase = String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:8000/api/v1');

void main() {
  runApp(const LegalOfficialApp());
}

class LegalOfficialApp extends StatefulWidget {
  const LegalOfficialApp({super.key});
  @override
  State<LegalOfficialApp> createState() => _LegalOfficialAppState();
}

class _LegalOfficialAppState extends State<LegalOfficialApp> {
  final api = CourtApiClient(baseUrl: apiBase);
  bool dark = false;
  Map<String, dynamic>? me;
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    try {
      final token = await api.getAccessToken();
      if (token != null) me = await api.me();
    } catch (_) {
      await api.clearTokens();
      me = null;
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  void _setMe(Map<String, dynamic>? value) => setState(() => me = value);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Law Suit - Legal Official',
      debugShowCheckedModeBanner: false,
      theme: buildCourtTheme(dark: false),
      darkTheme: buildCourtTheme(dark: true),
      themeMode: dark ? ThemeMode.dark : ThemeMode.light,
      home: loading
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : me == null
              ? LoginScreen(api: api, onLoggedIn: (m) => _setMe(m))
              : HomeShell(api: api, me: me!, onLogout: () => _setMe(null), onToggleTheme: () => setState(() => dark = !dark), dark: dark),
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.api, required this.onLoggedIn});
  final CourtApiClient api;
  final void Function(Map<String, dynamic> me) onLoggedIn;
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final email = TextEditingController();
  final password = TextEditingController();
  String? error;
  bool busy = false;

  Future<void> _submit() async {
    setState(() { busy = true; error = null; });
    try {
      await widget.api.login(email: email.text.trim(), password: password.text, platform: 'legal_android');
      final me = await widget.api.me();
      widget.onLoggedIn(me);
    } catch (e) {
      setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Icon(Icons.balance, size: 52, color: CourtColors.green),
                  const SizedBox(height: 16),
                  Text('Law Suit', style: Theme.of(context).textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.bold)),
                  const SizedBox(height: 6),
                  Text('Legal Official Portal', style: TextStyle(color: CourtColors.textSecondary)),
                  const SizedBox(height: 28),
                  if (error != null) Container(padding: const EdgeInsets.all(12), margin: const EdgeInsets.only(bottom: 12), decoration: BoxDecoration(color: const Color(0xFFFEE2E2), borderRadius: BorderRadius.circular(10)), child: Text(error!, style: const TextStyle(color: Color(0xFFB91C1C)))),
                  TextField(controller: email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email address')),
                  const SizedBox(height: 12),
                  TextField(controller: password, obscureText: true, decoration: const InputDecoration(labelText: 'Password')),
                  const SizedBox(height: 20),
                  ElevatedButton(onPressed: busy ? null : _submit, child: Text(busy ? 'Signing in...' : 'Sign in')),
                  const SizedBox(height: 16),
                  const Text('Use your institution staff account. Data is tenant-isolated and audited.', textAlign: TextAlign.center, style: TextStyle(color: CourtColors.textSecondary, fontSize: 12)),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key, required this.api, required this.me, required this.onLogout, required this.onToggleTheme, required this.dark});
  final CourtApiClient api;
  final Map<String, dynamic> me;
  final VoidCallback onLogout;
  final VoidCallback onToggleTheme;
  final bool dark;
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int index = 0;

  @override
  Widget build(BuildContext context) {
    final pages = [
      DashboardScreen(api: widget.api),
      CasesScreen(api: widget.api),
      ClientsScreen(api: widget.api),
      MessagesScreen(api: widget.api),
      MoreScreen(api: widget.api, me: widget.me, onLogout: () async { await widget.api.logout(); widget.onLogout(); }, onToggleTheme: widget.onToggleTheme, dark: widget.dark),
    ];
    return Scaffold(
      appBar: AppBar(
        title: const Text('Law Suit'),
        actions: [
          IconButton(onPressed: widget.onToggleTheme, icon: Icon(widget.dark ? Icons.light_mode : Icons.dark_mode)),
          IconButton(onPressed: () async { await widget.api.logout(); widget.onLogout(); }, icon: const Icon(Icons.logout)),
        ],
      ),
      body: pages[index],
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (i) => setState(() => index = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.work_outline), selectedIcon: Icon(Icons.work), label: 'Cases'),
          NavigationDestination(icon: Icon(Icons.people_outline), selectedIcon: Icon(Icons.people), label: 'Clients'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble), label: 'Messages'),
          NavigationDestination(icon: Icon(Icons.menu), label: 'More'),
        ],
      ),
    );
  }
}

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key, required this.api});
  final CourtApiClient api;
  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}
class _DashboardScreenState extends State<DashboardScreen> {
  Map<String, dynamic>? stats;
  String? error;
  @override
  void initState() { super.initState(); _load(); }
  Future<void> _load() async {
    try { stats = await widget.api.get('/admin/dashboard') as Map<String, dynamic>; } catch (e) { error = e.toString(); }
    if (mounted) setState(() {});
  }
  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(16), children: [
      Text('Dashboard', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 4),
      const Text('Overview of your institution work.', style: TextStyle(color: CourtColors.textSecondary)),
      const SizedBox(height: 16),
      if (error != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(error!, style: const TextStyle(color: CourtColors.danger))),
      Wrap(spacing: 12, runSpacing: 12, children: [
        _stat('Cases', '${stats?['total_cases'] ?? '—'}', Icons.work),
        _stat('Users', '${stats?['total_users'] ?? '—'}', Icons.people),
        _stat('Documents', '${stats?['total_documents'] ?? '—'}', Icons.folder),
        _stat('Alerts', '${stats?['security_alerts'] ?? '—'}', Icons.shield),
      ]),
      const SizedBox(height: 20),
      Card(child: ListTile(leading: const Icon(Icons.info_outline, color: CourtColors.green), title: const Text('Connected to centralized API'), subtitle: Text('Base: $apiBase'))),
    ]));
  }
  Widget _stat(String label, String value, IconData icon) => SizedBox(width: 170, child: Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Icon(icon, color: CourtColors.green), const SizedBox(height: 12), Text(value, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold)), Text(label, style: const TextStyle(color: CourtColors.textSecondary))]))));
}

class CasesScreen extends StatefulWidget {
  const CasesScreen({super.key, required this.api});
  final CourtApiClient api;
  @override
  State<CasesScreen> createState() => _CasesScreenState();
}
class _CasesScreenState extends State<CasesScreen> {
  List<dynamic> items = []; String? error; bool loading = true;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { setState(() { loading = true; error = null; }); try { final r = await widget.api.get('/cases') as Map<String, dynamic>; items = (r['items'] as List?) ?? []; } catch (e) { error = e.toString(); } if (mounted) setState(() => loading = false); }
  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(16), children: [
      Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text('Cases', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)), IconButton(onPressed: _load, icon: const Icon(Icons.refresh))]),
      const SizedBox(height: 8),
      if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)),
      if (loading) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
      ...items.map((c) => Card(child: ListTile(leading: const Icon(Icons.work, color: CourtColors.green), title: Text(c['title'] ?? ''), subtitle: Text('${c['case_number'] ?? ''} • ${(c['category'] ?? '').toString().replaceAll('_',' ')}'), trailing: _badge(c['status'] ?? '')))),
      if (!loading && items.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('No cases found.'))),
    ]));
  }
}

class ClientsScreen extends StatefulWidget {
  const ClientsScreen({super.key, required this.api});
  final CourtApiClient api;
  @override State<ClientsScreen> createState() => _ClientsScreenState();
}
class _ClientsScreenState extends State<ClientsScreen> {
  List<dynamic> items = []; String? error; bool loading = true;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { setState(() { loading = true; error = null; }); try { final r = await widget.api.get('/clients') as Map<String, dynamic>; items = (r['items'] as List?) ?? []; } catch (e) { error = e.toString(); } if (mounted) setState(() => loading = false); }
  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(onRefresh: _load, child: ListView(padding: const EdgeInsets.all(16), children: [
      Text('Clients', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 8),
      if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)),
      if (loading) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
      ...items.map((c) { final u = (c['user'] as Map?) ?? {}; return Card(child: ListTile(leading: const CircleAvatar(backgroundColor: CourtColors.muted, child: Icon(Icons.person, color: CourtColors.greenDark)), title: Text((u['full_name'] ?? c['id'] ?? '').toString()), subtitle: Text((u['email'] ?? u['crn'] ?? '').toString()), trailing: _badge(c['status'] ?? ''))); }),
      if (!loading && items.isEmpty) const Padding(padding: EdgeInsets.all(24), child: Center(child: Text('No clients found.'))),
    ]));
  }
}

class MessagesScreen extends StatefulWidget {
  const MessagesScreen({super.key, required this.api});
  final CourtApiClient api;
  @override State<MessagesScreen> createState() => _MessagesScreenState();
}
class _MessagesScreenState extends State<MessagesScreen> {
  final threadCtrl = TextEditingController();
  final msgCtrl = TextEditingController();
  List<dynamic> messages = []; String? error;
  Future<void> _load() async { if (threadCtrl.text.trim().isEmpty) return; try { messages = await widget.api.get('/collaboration/chat/threads/${threadCtrl.text.trim()}/messages') as List<dynamic>; error = null; } catch (e) { error = e.toString(); } setState(() {}); }
  Future<void> _send() async { if (msgCtrl.text.trim().isEmpty) return; try { final res = await widget.api.post('/collaboration/chat/messages', {'thread_id': threadCtrl.text.trim().isEmpty ? null : threadCtrl.text.trim(), 'content': msgCtrl.text.trim(), 'visibility': 'internal'}) as Map<String, dynamic>; threadCtrl.text = (res['thread_id'] ?? threadCtrl.text).toString(); msgCtrl.clear(); await _load(); } catch (e) { setState(() => error = e.toString()); } }
  @override
  Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(16), children: [
      Text('Messages', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 8),
      TextField(controller: threadCtrl, decoration: InputDecoration(labelText: 'Thread ID (optional for existing thread)', suffixIcon: IconButton(icon: const Icon(Icons.refresh), onPressed: _load))),
      const SizedBox(height: 12),
      if (error != null) Text(error!, style: const TextStyle(color: CourtColors.danger)),
      ...messages.map((m) => Card(child: Padding(padding: const EdgeInsets.all(12), child: Text((m['content'] ?? '').toString())))),
      const SizedBox(height: 12),
      TextField(controller: msgCtrl, decoration: const InputDecoration(labelText: 'Type a message')),
      const SizedBox(height: 8),
      ElevatedButton(onPressed: _send, child: const Text('Send')),
    ]);
  }
}

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key, required this.api, required this.me, required this.onLogout, required this.onToggleTheme, required this.dark});
  final CourtApiClient api;
  final Map<String, dynamic> me;
  final VoidCallback onLogout;
  final VoidCallback onToggleTheme;
  final bool dark;
  @override
  Widget build(BuildContext context) {
    return ListView(padding: const EdgeInsets.all(16), children: [
      Text('More', style: Theme.of(context).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.bold)),
      const SizedBox(height: 12),
      Card(child: ListTile(leading: const Icon(Icons.person, color: CourtColors.green), title: Text((me['full_name'] ?? '').toString()), subtitle: Text((me['email'] ?? '').toString()))),
      Card(child: ListTile(leading: const Icon(Icons.badge, color: CourtColors.green), title: const Text('Roles'), subtitle: Text(((me['roles'] as List?) ?? []).join(', ')))),
      Card(child: ListTile(leading: Icon(dark ? Icons.light_mode : Icons.dark_mode, color: CourtColors.green), title: const Text('Toggle theme'), onTap: onToggleTheme)),
      Card(child: ListTile(leading: const Icon(Icons.notifications, color: CourtColors.green), title: const Text('Notifications'), subtitle: const Text('View in web portal / next screen'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => NotificationsScreen(api: api))))),
      Card(child: ListTile(leading: const Icon(Icons.folder, color: CourtColors.green), title: const Text('Documents'), subtitle: const Text('Authorized document access'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => DocumentsScreen(api: api))))),
      Card(child: ListTile(leading: const Icon(Icons.receipt_long, color: CourtColors.green), title: const Text('Invoices'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => InvoicesScreen(api: api))))),
      Card(child: ListTile(leading: const Icon(Icons.event, color: CourtColors.green), title: const Text('Meetings'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => MeetingsScreen(api: api))))),
      Card(child: ListTile(leading: const Icon(Icons.support_agent, color: CourtColors.green), title: const Text('Support'), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => SupportScreen(api: api))))),
      const SizedBox(height: 8),
      ElevatedButton.icon(onPressed: onLogout, icon: const Icon(Icons.logout), label: const Text('Sign out'), style: ElevatedButton.styleFrom(backgroundColor: CourtColors.danger)),
    ]);
  }
}

class NotificationsScreen extends StatefulWidget { const NotificationsScreen({super.key, required this.api}); final CourtApiClient api; @override State<NotificationsScreen> createState() => _NotificationsScreenState(); }
class _NotificationsScreenState extends State<NotificationsScreen> {
  List<dynamic> items = []; String? error;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { items = await widget.api.get('/collaboration/notifications') as List<dynamic>; } catch (e) { error = e.toString(); } setState(() {}); }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Notifications')), body: ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!), ...items.map((n) => Card(child: ListTile(title: Text(n['title'] ?? ''), subtitle: Text(n['body'] ?? '')))), if (items.isEmpty && error == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('No notifications.')))]));
}

class DocumentsScreen extends StatefulWidget { const DocumentsScreen({super.key, required this.api}); final CourtApiClient api; @override State<DocumentsScreen> createState() => _DocumentsScreenState(); }
class _DocumentsScreenState extends State<DocumentsScreen> {
  List<dynamic> items = []; String? error;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { final r = await widget.api.get('/collaboration/documents') as Map<String, dynamic>; items = (r['items'] as List?) ?? []; } catch (e) { error = e.toString(); } setState(() {}); }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Documents')), body: ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!), ...items.map((d) => Card(child: ListTile(leading: const Icon(Icons.description, color: CourtColors.green), title: Text(d['title'] ?? ''), subtitle: Text((d['visibility'] ?? '').toString())))), if (items.isEmpty && error == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('No documents.')))]));
}

class InvoicesScreen extends StatefulWidget { const InvoicesScreen({super.key, required this.api}); final CourtApiClient api; @override State<InvoicesScreen> createState() => _InvoicesScreenState(); }
class _InvoicesScreenState extends State<InvoicesScreen> {
  List<dynamic> items = []; String? error;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { final r = await widget.api.get('/finance/invoices') as Map<String, dynamic>; items = (r['items'] as List?) ?? []; } catch (e) { error = e.toString(); } setState(() {}); }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Invoices')), body: ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!), ...items.map((i) => Card(child: ListTile(leading: const Icon(Icons.receipt_long, color: CourtColors.green), title: Text(i['number'] ?? ''), subtitle: Text('${i['amount']} ${i['currency'] ?? ''}'), trailing: _badge(i['status'] ?? '')))), if (items.isEmpty && error == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('No invoices.')))]));
}

class MeetingsScreen extends StatefulWidget { const MeetingsScreen({super.key, required this.api}); final CourtApiClient api; @override State<MeetingsScreen> createState() => _MeetingsScreenState(); }
class _MeetingsScreenState extends State<MeetingsScreen> {
  List<dynamic> items = []; String? error;
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { items = await widget.api.get('/collaboration/meetings') as List<dynamic>; } catch (e) { error = e.toString(); } setState(() {}); }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Meetings')), body: ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!), ...items.map((m) => Card(child: ListTile(leading: const Icon(Icons.event, color: CourtColors.green), title: Text(m['title'] ?? ''), subtitle: Text((m['starts_at'] ?? '').toString())))), if (items.isEmpty && error == null) const Center(child: Padding(padding: EdgeInsets.all(24), child: Text('No meetings.')))]));
}

class SupportScreen extends StatefulWidget { const SupportScreen({super.key, required this.api}); final CourtApiClient api; @override State<SupportScreen> createState() => _SupportScreenState(); }
class _SupportScreenState extends State<SupportScreen> {
  List<dynamic> items = []; String? error;
  final subject = TextEditingController(); final desc = TextEditingController();
  @override void initState() { super.initState(); _load(); }
  Future<void> _load() async { try { items = await widget.api.get('/support/tickets') as List<dynamic>; } catch (e) { error = e.toString(); } setState(() {}); }
  Future<void> _create() async { try { await widget.api.post('/support/tickets', {'subject': subject.text, 'category': 'general', 'priority': 'Medium', 'description': desc.text}); subject.clear(); desc.clear(); await _load(); } catch (e) { setState(() => error = e.toString()); } }
  @override Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Support')), body: ListView(padding: const EdgeInsets.all(16), children: [if (error != null) Text(error!), TextField(controller: subject, decoration: const InputDecoration(labelText: 'Subject')), const SizedBox(height: 8), TextField(controller: desc, decoration: const InputDecoration(labelText: 'Description')), const SizedBox(height: 8), ElevatedButton(onPressed: _create, child: const Text('Submit ticket')), const SizedBox(height: 16), ...items.map((t) => Card(child: ListTile(title: Text(t['subject'] ?? ''), trailing: _badge(t['status'] ?? ''))))]));
}

Widget _badge(String status) {
  final s = status.toLowerCase();
  final color = (s.contains('active') || s.contains('open') || s.contains('paid') || s.contains('approved')) ? CourtColors.green : (s.contains('reject') || s.contains('overdue') ? CourtColors.danger : CourtColors.textSecondary);
  return Text(status, style: TextStyle(color: color, fontWeight: FontWeight.w600, fontSize: 12));
}
