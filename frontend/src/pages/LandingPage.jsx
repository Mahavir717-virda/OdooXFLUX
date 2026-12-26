import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Languages,
  Receipt,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import PublicNavbar from '../components/PublicNavbar';
import Footer from '../components/Footer';
import loginSunrise from '../assets/login-sunrise.jpg';
import DhartiHero from '../components/DhartiHero';

const FEATURES = [
  {
    title: 'Easy Equipment Booking',
    description:
      'Request tractors, harvesters, seed drills, and implements quickly by phone, WhatsApp, or web.',
    icon: ClipboardList,
  },
  {
    title: 'Smart Machine Scheduling',
    description:
      'Coordinate operator assignments, travel time, and fair queues while preventing double bookings.',
    icon: CalendarDays,
  },
  {
    title: 'Farmer Management',
    description:
      'Store farmer profiles, villages, and saved field areas so returning farmers book faster.',
    icon: Users,
  },
  {
    title: 'Operator Management',
    description:
      'Track operator availability, assigned jobs, meter readings, actual hours, and completed acres.',
    icon: UserCog,
  },
  {
    title: 'Transparent Billing',
    description:
      'Generate clear invoices from verified job records with cash and UPI payment tracking.',
    icon: Receipt,
  },
  {
    title: 'Equipment Maintenance',
    description:
      'Schedule preventive service, log breakdowns, track spare parts, and alert affected bookings.',
    icon: Wrench,
  },
  {
    title: 'Hindi-Friendly Assistance',
    description:
      'Simple workflows designed for rural operators and farmers with clear, accessible labels.',
    icon: Languages,
  },
  {
    title: 'Business Analytics',
    description:
      'Monitor income by machine, fuel costs, equipment utilization, and village-wise dues.',
    icon: BarChart3,
  },
];

const STEPS = [
  {
    number: '1',
    title: 'Register as a farmer',
    description: 'Create your Dharti account with your name, mobile number, and email.',
  },
  {
    number: '2',
    title: 'Select required equipment',
    description: 'Choose from tractors, harvesters, rotavators, seed drills, and farm tools.',
  },
  {
    number: '3',
    title: 'Book your preferred date',
    description: 'Pick your crop, field area, and preferred date with fair queue scheduling.',
  },
  {
    number: '4',
    title: 'Get equipment and complete farming work',
    description: 'Track completed hours, confirm work, and pay transparently.',
  },
];

export default function LandingPage() {
  return (
    <div className="landing-page">
      <PublicNavbar />

      {/* Full-Width Sunrise Tractor Hero matching Login & Dashboard */}
      <section id="home" className="landing-hero">
        <img
          src={loginSunrise}
          alt="Indian farmer driving a green tractor in a sunlit green field"
          className="landing-hero-img"
        />
        <div className="landing-hero-overlay" aria-hidden="true" />
        <div className="landing-container landing-hero-inner">
          <div className="landing-hero-copy">
            <div className="landing-hero-pill">
              <Sprout size={15} aria-hidden="true" />
              <span>Agricultural Equipment Rental Platform</span>
            </div>
            <h1 className="landing-hero-title">
              Smart Agricultural Equipment Rental, Made Simple.
            </h1>
            <p className="landing-hero-subtitle">
              Empowering farmers with easy access to tractors, harvesters, seed
              drills and essential farming equipment through one simple platform.
            </p>
            <div className="hero-actions">
              <Link to="/signup" className="btn btn-lg landing-btn-gold">
                Get Started
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a href="#features" className="btn btn-lg landing-btn-glass">
                Explore Features
              </a>
            </div>
          </div>
        </div>
      </section>
      <DhartiHero />

      {/* Features Section */}
      <section id="features" className="section">
        <div className="landing-container">
          <div className="section-header">
            <span className="section-kicker">Platform Features</span>
            <h2 className="section-title">
              Everything You Need to Run Agri Equipment Rentals
            </h2>
            <p className="section-desc">
              Built for farmers, operators, and custom hiring centres to coordinate
              machines, schedules, maintenance, and billing smoothly.
            </p>
          </div>

          <div className="features-grid">
            {FEATURES.map(({ title, description, icon: Icon }) => (
              <div key={title} className="feature-card">
                <div className="feature-icon" aria-hidden="true">
                  <Icon size={22} />
                </div>
                <h3 className="feature-title">{title}</h3>
                <p className="feature-desc">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="section">
        <div className="landing-container">
          <div className="section-header">
            <span className="section-kicker">How It Works</span>
            <h2 className="section-title">Four Simple Steps to the Field</h2>
            <p className="section-desc">
              From farmer registration to confirmed work completion and billing,
              every step stays clear and organized.
            </p>
          </div>

          <div className="steps-grid">
            {STEPS.map((step) => (
              <div key={step.number} className="step-card">
                <div className="step-number">{step.number}</div>
                <h3 className="step-title">{step.title}</h3>
                <p className="step-desc">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="section">
        <div className="landing-container">
          <div className="about-grid">
            <div>
              <span className="section-kicker">About Us</span>
              <h2 className="section-title" style={{ textAlign: 'left' }}>
                Built for Rural Rental Businesses &amp; Farmers
              </h2>
              <p className="section-desc" style={{ textAlign: 'left' }}>
                Dharti Agri Rentals replaces scattered notebooks and phone-call
                confusion with one reliable management platform. Rental owners get
                full visibility over machines, fuel, maintenance, and dues, while
                farmers get fair scheduling and transparent billing.
              </p>
              <ul className="about-list">
                <li>
                  <CheckCircle2 size={18} className="about-list-icon" aria-hidden="true" />
                  <span>Fair queue ordering with backend-verified machine availability</span>
                </li>
                <li>
                  <CheckCircle2 size={18} className="about-list-icon" aria-hidden="true" />
                  <span>Saved farmer profiles and field areas to avoid repeat data entry</span>
                </li>
                <li>
                  <CheckCircle2 size={18} className="about-list-icon" aria-hidden="true" />
                  <span>Complete lifecycle tracking from booking to work confirmation &amp; invoice</span>
                </li>
              </ul>
            </div>

            <div className="about-panel">
              <div className="about-highlight">
                <strong>One Fleet Hub</strong>
                <span>Tractors, harvesters, seed drills, and hand tools managed together.</span>
              </div>
              <div className="about-highlight">
                <strong>Fair Dispatch</strong>
                <span>Clear scheduling queue with conflict alerts and rainfall tracking.</span>
              </div>
              <div className="about-highlight">
                <strong>Verified Work</strong>
                <span>Start/end meter readings, actual acres, and farmer confirmations.</span>
              </div>
              <div className="about-highlight">
                <strong>Clear Accounts</strong>
                <span>Invoices, cash/UPI collections, wages, and subsidy tracking.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
