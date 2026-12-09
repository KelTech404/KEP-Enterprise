import { Link } from 'react-router-dom';
import {
  Users, LogIn, BarChart3, FileText, CheckCircle2, Shield,
  TrendingUp, Download, ChevronDown, Layers, Star,
  Heart, Activity, ArrowRight, Building2, Landmark
} from 'lucide-react';
import { PRODUCT } from '../lib/org';

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background font-sans">
      {/* ── Navigation ── */}
      <nav className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-100 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link to="/" className="flex items-center gap-2.5 hover:opacity-90 transition-opacity">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <Layers className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-foreground text-base leading-tight">
                {PRODUCT.shortName}
              </span>
            </Link>
            <div className="flex items-center gap-3">
              <a href="#features" className="hidden sm:block text-sm text-gray-600 hover:text-foreground transition-colors">
                Features
              </a>
              <a href="#how-it-works" className="hidden sm:block text-sm text-gray-600 hover:text-foreground transition-colors">
                How It Works
              </a>
              <Link
                to="/login"
                className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary-600 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Sign In
              </Link>
            </div>
          </div>
        </div>
      </nav>

      {/* ── Hero ── */}
      <section className="relative bg-gradient-to-br from-primary-800 via-primary-700 to-secondary-700 text-white overflow-hidden">
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.6) 1px, transparent 1px)',
            backgroundSize: '32px 32px',
          }}
        />
        <div
          className="absolute inset-0 opacity-10"
          style={{
            backgroundImage: `url('https://images.pexels.com/photos/3184418/pexels-photo-3184418.jpeg?auto=compress&cs=tinysrgb&w=1600')`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 lg:py-36 text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide mb-7 uppercase">
            <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            Built for small community organizations
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-[1.15] mb-6 max-w-3xl mx-auto">
            Manage your programs.{' '}
            <span className="text-accent">Measure your impact.</span>
          </h1>

          <p className="text-lg sm:text-xl text-primary-100 max-w-2xl mx-auto mb-10 leading-relaxed">
            {PRODUCT.description}
          </p>

          <div className="flex flex-col items-center gap-4">
            <Link
              to="/home"
              className="inline-flex items-center justify-center gap-2 bg-accent hover:bg-accent-600 text-white px-8 py-4 rounded-xl font-semibold text-base transition-all shadow-lg hover:shadow-xl w-full sm:w-auto"
            >
              <LogIn className="w-5 h-5" />
              Sign Into your Non-Profit Hub
            </Link>
            <a
              href="#features"
              className="inline-flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 border border-white/30 text-white px-8 py-4 rounded-xl font-semibold text-base transition-all w-full sm:w-auto"
            >
              <ChevronDown className="w-5 h-5" />
              See the Platform
            </a>
          </div>
        </div>
      </section>

      {/* ── Stats Strip ── */}
      <section className="bg-secondary text-white py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 text-center">
            {[
              { value: '6+', label: 'Program Types' },
              { value: '1–50', label: 'Ambassador Scale' },
              { value: '100%', label: 'Non-Profit Focused' },
              { value: '24 / 7', label: 'Platform Access' },
            ].map(stat => (
              <div key={stat.label}>
                <p className="text-3xl font-bold mb-1">{stat.value}</p>
                <p className="text-secondary-100 text-sm">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Problem → Value ── */}
      <section className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Less chaos. More clarity.
            </h2>
            <p className="text-lg text-gray-600 max-w-xl mx-auto">
              Small organizations deserve tools built at their scale — not watered-down enterprise software.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: <FileText className="w-6 h-6" />,
                before: 'Scattered spreadsheets',
                after: 'One unified reporting hub',
                detail: 'Ambassadors submit monthly reports in a guided form. Every submission lands in a single, searchable dashboard.',
                color: 'text-primary bg-primary/10',
              },
              {
                icon: <BarChart3 className="w-6 h-6" />,
                before: 'Guessing at impact',
                after: 'Real-time program dashboards',
                detail: 'Live metrics for seniors served, first-time participants, benefits assistance, village connections, and more.',
                color: 'text-secondary bg-secondary/10',
              },
              {
                icon: <Download className="w-6 h-6" />,
                before: 'Manual board reports',
                after: 'One-click CSV export',
                detail: "Export the previous month's complete data to Excel-ready CSV. Spend your time on impact, not formatting.",
                color: 'text-accent bg-accent/10',
              },
            ].map(item => (
              <div key={item.after} className="text-center group">
                <div className={`w-14 h-14 rounded-2xl ${item.color} flex items-center justify-center mx-auto mb-5 transition-transform group-hover:scale-110`}>
                  {item.icon}
                </div>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1 line-through">
                  {item.before}
                </p>
                <h3 className="text-xl font-bold text-foreground mb-2">{item.after}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features ── */}
      <section id="features" className="py-20 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Everything your organization needs
            </h2>
            <p className="text-lg text-gray-600 max-w-xl mx-auto">
              Purpose-built features for community program management — nothing more, nothing less.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              {
                icon: <FileText className="w-6 h-6" />,
                title: 'Ambassador Monthly Reporting',
                desc: 'Guided forms capture seniors served, activities, referrals, village connections, and follow-up needs — every month.',
                color: 'bg-primary/10 text-primary',
              },
              {
                icon: <BarChart3 className="w-6 h-6" />,
                title: 'Multi-Program Dashboards',
                desc: 'Each program gets its own dashboard showing real-time submissions, metrics, and trends.',
                color: 'bg-secondary/10 text-secondary',
              },
              {
                icon: <TrendingUp className="w-6 h-6" />,
                title: 'Executive Overview',
                desc: 'The founder / ED sees org-wide KPIs, ambassador activity, monthly trends, and pending follow-ups in one view.',
                color: 'bg-accent/10 text-accent',
              },
              {
                icon: <Users className="w-6 h-6" />,
                title: 'Ambassador Management',
                desc: "Staff can register new ambassadors, track submission history, and spot who hasn't reported for the month.",
                color: 'bg-success/10 text-success',
              },
              {
                icon: <Shield className="w-6 h-6" />,
                title: 'Role-Based Access',
                desc: 'Staff see the operational dashboard. Founders see the executive view. Ambassadors submit their own reports.',
                color: 'bg-primary/10 text-primary',
              },
              {
                icon: <Download className="w-6 h-6" />,
                title: 'CSV Export for Board Reporting',
                desc: "Export the previous month's ambassador data to a CSV file that opens natively in Excel — in one click.",
                color: 'bg-secondary/10 text-secondary',
              },
            ].map(feat => (
              <div
                key={feat.title}
                className="bg-white rounded-2xl border border-gray-100 p-6 hover:shadow-md transition-all hover:-translate-y-0.5"
              >
                <div className={`w-11 h-11 rounded-xl ${feat.color} flex items-center justify-center mb-4`}>
                  {feat.icon}
                </div>
                <h3 className="font-semibold text-foreground mb-2">{feat.title}</h3>
                <p className="text-sm text-gray-600 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Up and running in three steps
            </h2>
            <p className="text-lg text-gray-600 max-w-xl mx-auto">
              No IT department required. No six-month onboarding. Just your programs, organized.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8 relative">
            <div className="hidden md:block absolute top-8 left-1/3 right-1/3 h-0.5 bg-gradient-to-r from-primary/20 via-secondary/20 to-accent/20" />
            {[
              {
                step: 1,
                title: 'Set up your organization',
                desc: 'Your programs and roles are configured upfront. Ambassadors, staff, and executives each get the right access level automatically.',
                color: 'bg-primary text-white',
              },
              {
                step: 2,
                title: 'Invite your ambassadors',
                desc: 'Staff register ambassadors by name, church, and contact details. Ambassadors receive login access to submit their monthly reports.',
                color: 'bg-secondary text-white',
              },
              {
                step: 3,
                title: 'Track impact in real time',
                desc: 'Reports flow into dashboards instantly. The Executive sees the big picture. Staff manage follow-ups. Everyone has the data they need.',
                color: 'bg-accent text-white',
              },
            ].map(s => (
              <div key={s.step} className="flex flex-col items-center text-center">
                <div className={`w-16 h-16 rounded-full ${s.color} text-2xl font-bold flex items-center justify-center mb-5 shadow-md z-10`}>
                  {s.step}
                </div>
                <h3 className="text-xl font-semibold text-foreground mb-2">{s.title}</h3>
                <p className="text-gray-600 text-sm leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Programs Supported ── */}
      <section className="py-20 bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Built for the programs you run
            </h2>
            <p className="text-lg text-gray-600 max-w-xl mx-auto">
              Whether you serve seniors, youth, or entire neighborhoods — the platform adapts to your program structure.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { icon: <Heart className="w-5 h-5" />, label: 'Senior Services', color: 'text-primary bg-primary/10' },
              { icon: <Building2 className="w-5 h-5" />, label: 'Senior Villages', color: 'text-accent bg-accent/10' },
              { icon: <Users className="w-5 h-5" />, label: 'Community Outreach', color: 'text-secondary bg-secondary/10' },
              { icon: <Star className="w-5 h-5" />, label: 'Youth Programs', color: 'text-success bg-success/10' },
              { icon: <Activity className="w-5 h-5" />, label: 'Wellness Programs', color: 'text-secondary bg-secondary/10' },
              { icon: <Landmark className="w-5 h-5" />, label: 'Faith-Based Programs', color: 'text-primary bg-primary/10' },
            ].map(p => (
              <div key={p.label} className="bg-white rounded-xl border border-gray-100 p-4 flex flex-col items-center text-center hover:shadow-sm transition-shadow">
                <div className={`w-10 h-10 rounded-lg ${p.color} flex items-center justify-center mb-3`}>
                  {p.icon}
                </div>
                <p className="text-sm font-medium text-foreground">{p.label}</p>
              </div>
            ))}
          </div>

        </div>
      </section>

      {/* ── Who It's For ── */}
      <section className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-bold text-foreground mb-4">
              Designed for every role in your organization
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                role: 'Executive Director / Founder',
                badge: 'bg-amber-100 text-amber-700',
                icon: <Shield className="w-5 h-5" />,
                desc: 'See the full picture across every program. Monitor KPIs, flag follow-ups, and export board-ready reports without digging through spreadsheets.',
                perks: ['Org-wide KPI dashboard', 'Monthly CSV export', 'Ambassador activity roster', 'Director call requests'],
              },
              {
                role: 'Program Staff',
                badge: 'bg-primary/10 text-primary',
                icon: <Layers className="w-5 h-5" />,
                desc: 'Manage ambassador records, review submissions, and track follow-up needs across all programs from a single operational hub.',
                perks: ['Multi-program dashboard', 'New ambassador registration', 'Pending follow-up queue', 'Per-program data view'],
              },
              {
                role: 'Community Support / Volunteer Staff',
                badge: 'bg-secondary/10 text-secondary',
                icon: <Users className="w-5 h-5" />,
                desc: 'Submit your monthly reports quickly and accurately. A structured form guides you through every metric — no training required.',
                perks: ['Guided monthly form', 'Secure login access', 'Activity checklists', 'Village connection tracking'],
              },
            ].map(persona => (
              <div key={persona.role} className="bg-background rounded-2xl p-6 border border-gray-100 hover:shadow-md transition-shadow">
                <div className="flex items-center gap-3 mb-4">
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${persona.badge}`}>
                    {persona.icon}
                    {persona.role}
                  </span>
                </div>
                <p className="text-sm text-gray-600 mb-4 leading-relaxed">{persona.desc}</p>
                <ul className="space-y-1.5">
                  {persona.perks.map(p => (
                    <li key={p} className="flex items-start gap-2 text-sm text-gray-700 leading-relaxed">
                      <CheckCircle2 className="w-3.5 h-3.5 text-secondary flex-shrink-0 mt-0.5" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA Banner ── */}
      <section className="py-20 bg-gradient-to-r from-secondary-700 via-secondary to-primary">
        <div className="max-w-3xl mx-auto px-4 text-center text-white">
          <h2 className="text-3xl sm:text-4xl font-bold mb-4">
            Ready to simplify your program management?
          </h2>
          <p className="text-secondary-100 text-lg mb-8 text-center whitespace-nowrap">
            Built for community impact. Simple enough for a one-person shop. Powerful enough to grow with you.
          </p>
          <Link
            to="/home"
            className="inline-flex items-center gap-2 bg-white text-secondary-700 hover:bg-secondary-50 px-8 py-4 rounded-xl font-bold text-base transition-all shadow-lg hover:shadow-xl"
          >
            <LogIn className="w-5 h-5" />
            Sign Into your Non-Profit Hub
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-primary-900 text-white py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <span className="font-bold text-base">{PRODUCT.name}</span>
              </div>
              <p className="text-primary-300 text-sm leading-relaxed">
                {PRODUCT.tagline}
              </p>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm uppercase tracking-wider text-primary-300">Platform</h4>
              <ul className="space-y-2 text-primary-200 text-sm">
                <li><Link to="/login" className="hover:text-white transition-colors">Sign In</Link></li>
                <li><a href="#features" className="hover:text-white transition-colors">Features</a></li>
                <li><a href="#how-it-works" className="hover:text-white transition-colors">How It Works</a></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-3 text-sm uppercase tracking-wider text-primary-300">Program Types</h4>
              <ul className="space-y-1.5 text-primary-200 text-sm">
                {['Senior Services', 'Senior Villages', 'Community Outreach', 'Youth Programs', 'Wellness Programs', 'Faith-Based Programs'].map(p => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="border-t border-primary-700 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-primary-400 text-xs">
            <p>Empowering communities through coordinated care and support.</p>
            <p>A platform for small non-profits.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
