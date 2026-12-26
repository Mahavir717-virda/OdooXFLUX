import { useEffect, useState } from 'react';
import {
  Building2,
  CreditCard,
  FileText,
  History,
  IndianRupee,
  KeyRound,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Tractor,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import PageHeader from '../components/PageHeader';
import InputField from '../components/InputField';
import Button from '../components/Button';
import DashboardCard from '../components/DashboardCard';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import Loading from '../components/Loading';
import SubsidyPanel from '../components/SubsidyPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { equipmentApi, operatorsApi, settingsApi } from '../services/api';

const SECTIONS = [
  { id: 'business', label: 'Business Profile', icon: Building2, desc: 'Company identity, logo, and contact info for invoices & reports.' },
  { id: 'pricing', label: 'Rental Pricing', icon: Tractor, desc: 'Effective-dated equipment rental rates. Never alters old invoices.' },
  { id: 'wages', label: 'Operator Wages', icon: Wallet, desc: 'Effective-dated hourly wage rates preserving historical work logs.' },
  { id: 'deposits', label: 'Deposits & Late Fees', icon: IndianRupee, desc: 'Small-tool security deposit defaults, late fees, and refund rules.' },
  { id: 'payments', label: 'Payment Config', icon: CreditCard, desc: 'Cash/UPI options, UPI ID, and manual reminder intervals.' },
  { id: 'invoices', label: 'Invoice Config', icon: FileText, desc: 'Invoice prefix, numbering sequence, PDF layout, and tax rules.' },
  { id: 'subsidy', label: 'Subsidy Management', icon: Landmark, desc: 'Default harvester subsidy rate (40%) and real subsidy claim tracking.' },
  { id: 'users', label: 'Users & Roles', icon: Users, desc: 'Manage accounts, roles, activation status, and password resets.', adminOnly: true },
  { id: 'audit', label: 'Audit Logs', icon: History, desc: 'Read-only trail of administrative and financial config changes.', adminOnly: true },
];

const EQUIPMENT_TYPE_OPTIONS = [
  { value: 'tractor_rotavator', label: 'Tractor + Rotavator' },
  { value: 'tractor', label: 'Tractor' },
  { value: 'rotavator', label: 'Rotavator' },
  { value: 'seed_drill', label: 'Seed Drill' },
  { value: 'combine_harvester', label: 'Combine Harvester' },
  { value: 'straw_reaper', label: 'Straw Reaper' },
  { value: 'small_tools', label: 'Small Tools' },
];

const BILLING_UNIT_OPTIONS = [
  { value: 'hour', label: 'Per Hour' },
  { value: 'acre', label: 'Per Acre' },
  { value: 'day', label: 'Per Day' },
];

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Owner / Admin (Full Access)' },
  { value: 'manager', label: 'Manager / Staff (Operations)' },
  { value: 'operator', label: 'Operator' },
  { value: 'farmer', label: 'Farmer' },
];

function money(val) {
  const num = Number(val ?? 0);
  return Number.isNaN(num)
    ? '₹0.00'
    : `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(val) {
  return val ? String(val).slice(0, 10) : '—';
}

function pretty(val) {
  return String(val || '—')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function Settings() {
  const { role } = useAuth();
  const isAdmin = role === ROLES.ADMIN;

  const visibleSections = SECTIONS.filter((s) => !s.adminOnly || isAdmin);
  const [activeTab, setActiveTab] = useState('business');

  const [form, setForm] = useState(null);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [pricingRules, setPricingRules] = useState([]);
  const [wageRates, setWageRates] = useState([]);
  const [depositSummary, setDepositSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [operators, setOperators] = useState([]);
  const [equipmentList, setEquipmentList] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Pricing Modal
  const [pricingOpen, setPricingOpen] = useState(false);
  const [editingPricing, setEditingPricing] = useState(null);
  const [pricingForm, setPricingForm] = useState({
    equipment_type: 'tractor_rotavator',
    equipment_id: '',
    label: 'Tractor + Rotavator',
    rate: '',
    billing_unit: 'hour',
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: '',
    is_active: true,
    includes_operator: true,
    includes_fuel: true,
    notes: '',
  });
  const [pricingError, setPricingError] = useState('');

  // Wage Rate Modal
  const [wageOpen, setWageOpen] = useState(false);
  const [wageForm, setWageForm] = useState({
    operator_id: '',
    hourly_wage: '150',
    effective_from: new Date().toISOString().slice(0, 10),
    effective_to: '',
    notes: '',
  });
  const [wageError, setWageError] = useState('');

  // User Modals
  const [userOpen, setUserOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    phone: '',
    role: 'manager',
    password: '',
    is_active: true,
  });
  const [userError, setUserError] = useState('');

  const [resetOpen, setResetOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');

  // Audit filters
  const [auditFilters, setAuditFilters] = useState({
    module: '',
    action: '',
    performed_by: '',
    from_date: '',
    to_date: '',
  });

  const loadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [settingsData, pricing, wages, depSum, ops, eq] = await Promise.all([
        settingsApi.get(),
        settingsApi.listPricing().catch(() => []),
        settingsApi.listWageRates().catch(() => []),
        settingsApi.getDepositSummary().catch(() => null),
        operatorsApi.list().catch(() => []),
        equipmentApi.list().catch(() => []),
      ]);
      setForm(settingsData);
      setSavedSnapshot(settingsData);
      setPricingRules(pricing);
      setWageRates(wages);
      setDepositSummary(depSum);
      setOperators(ops);
      setEquipmentList(eq);

      if (isAdmin) {
        const [userList, logList] = await Promise.all([
          settingsApi.listUsers().catch(() => []),
          settingsApi.listAuditLogs().catch(() => []),
        ]);
        setUsers(userList);
        setAuditLogs(logList);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      settingsApi.get(),
      settingsApi.listPricing().catch(() => []),
      settingsApi.listWageRates().catch(() => []),
      settingsApi.getDepositSummary().catch(() => null),
      operatorsApi.list().catch(() => []),
      equipmentApi.list().catch(() => []),
    ])
      .then(async ([settingsData, pricing, wages, depSum, ops, eq]) => {
        if (!active) return;
        setForm(settingsData);
        setSavedSnapshot(settingsData);
        setPricingRules(pricing);
        setWageRates(wages);
        setDepositSummary(depSum);
        setOperators(ops);
        setEquipmentList(eq);
        if (isAdmin) {
          const [userList, logList] = await Promise.all([
            settingsApi.listUsers().catch(() => []),
            settingsApi.listAuditLogs().catch(() => []),
          ]);
          if (!active) return;
          setUsers(userList);
          setAuditLogs(logList);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const loadAudit = async () => {
    if (!isAdmin) return;
    try {
      const params = Object.fromEntries(
        Object.entries(auditFilters).filter(([, v]) => String(v || '').trim() !== '')
      );
      setAuditLogs(await settingsApi.listAuditLogs(params));
    } catch (err) {
      setError(err?.message || 'Failed to load audit logs.');
    }
  };

  const handleSaveSettings = async (sectionKey) => {
    if (!isAdmin || !form) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await settingsApi.update({
        ...form,
        _section: sectionKey,
        reason: `Updated ${pretty(sectionKey)} settings`,
      });
      setForm(updated);
      setSavedSnapshot(updated);
      setSuccess(`${pretty(sectionKey)} settings saved permanently to database.`);
      if (isAdmin) {
        settingsApi.listAuditLogs().then(setAuditLogs).catch(() => {});
      }
    } catch (err) {
      setError(err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelChanges = () => {
    if (savedSnapshot) setForm(savedSnapshot);
    setError('');
    setSuccess('');
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    if (file.size > 1_500_000) {
      setError('Logo image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((p) => ({ ...p, business_logo_url: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const togglePaymentMethod = (method) => {
    setForm((prev) => {
      const current = Array.isArray(prev.supported_payment_methods)
        ? prev.supported_payment_methods
        : ['cash', 'upi'];
      const next = current.includes(method)
        ? current.filter((m) => m !== method)
        : [...current, method];
      return { ...prev, supported_payment_methods: next.length ? next : current };
    });
  };

  // Pricing CRUD
  const handleSavePricing = async (e) => {
    e.preventDefault();
    setPricingError('');
    try {
      if (editingPricing) {
        await settingsApi.updatePricing(editingPricing.id, pricingForm);
        setSuccess('Rental pricing rule updated.');
      } else {
        await settingsApi.createPricing(pricingForm);
        setSuccess('New effective-dated rental pricing rule added.');
      }
      setPricingOpen(false);
      setEditingPricing(null);
      setPricingRules(await settingsApi.listPricing());
      if (isAdmin) settingsApi.listAuditLogs().then(setAuditLogs).catch(() => {});
    } catch (err) {
      setPricingError(err?.message || 'Failed to save pricing rule.');
    }
  };

  const handleTogglePricing = async (row) => {
    try {
      await settingsApi.updatePricing(row.id, { is_active: !row.is_active });
      setPricingRules(await settingsApi.listPricing());
      setSuccess(`Pricing rule ${row.is_active ? 'deactivated' : 'activated'}.`);
    } catch (err) {
      setError(err?.message || 'Failed to update pricing status.');
    }
  };

  // Wage rate CRUD
  const handleSaveWage = async (e) => {
    e.preventDefault();
    setWageError('');
    try {
      await settingsApi.createWageRate(wageForm);
      setSuccess('Operator wage rate saved. Historical completed jobs remain unchanged.');
      setWageOpen(false);
      setWageRates(await settingsApi.listWageRates());
      if (isAdmin) settingsApi.listAuditLogs().then(setAuditLogs).catch(() => {});
    } catch (err) {
      setWageError(err?.message || 'Failed to save wage rate.');
    }
  };

  // User CRUD
  const handleSaveUser = async (e) => {
    e.preventDefault();
    setUserError('');
    try {
      if (editingUser) {
        await settingsApi.updateUser(editingUser.id, {
          name: userForm.name,
          email: userForm.email,
          phone: userForm.phone,
          role: userForm.role,
          is_active: userForm.is_active,
        });
        setSuccess('User updated successfully.');
      } else {
        await settingsApi.createUser(userForm);
        setSuccess('New user created successfully.');
      }
      setUserOpen(false);
      setEditingUser(null);
      setUsers(await settingsApi.listUsers());
      settingsApi.listAuditLogs().then(setAuditLogs).catch(() => {});
    } catch (err) {
      setUserError(err?.message || 'Failed to save user.');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetError('');
    if (newPassword.length < 8) {
      setResetError('Password must be at least 8 characters.');
      return;
    }
    try {
      await settingsApi.resetUserPassword(resetTarget.id, newPassword);
      setSuccess(`Password reset for ${resetTarget.name}.`);
      setResetOpen(false);
      setResetTarget(null);
      setNewPassword('');
      settingsApi.listAuditLogs().then(setAuditLogs).catch(() => {});
    } catch (err) {
      setResetError(err?.message || 'Failed to reset password.');
    }
  };

  const activeSection = visibleSections.find((s) => s.id === activeTab) || visibleSections[0];

  const renderSaveBar = (sectionKey) =>
    isAdmin ? (
      <div className="form-footer" style={{ marginTop: 18, justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <span style={{ fontSize: 12.5, color: '#66756b' }}>
          {form?.updated_at
            ? `Last updated: ${fmtDate(form.updated_at)}${form.updated_by_name ? ` by ${form.updated_by_name}` : ''}`
            : 'Saved directly to PostgreSQL database'}
        </span>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="outline" onClick={handleCancelChanges} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            icon={Save}
            onClick={() => handleSaveSettings(sectionKey)}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </div>
    ) : (
      <p style={{ marginTop: 14, fontSize: 13, color: '#66756b' }}>
        <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
        Read-only view. Only Owner / Admin can modify system settings.
      </p>
    );

  return (
    <div className="page">
      <PageHeader
        title="Settings & Administration"
        description="Central configuration for business profile, pricing, wages, deposits, payments, invoices, subsidies, users, and audit logs."
        actions={
          <Button variant="outline" icon={RefreshCw} onClick={loadAll} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && <ErrorBanner message={error} onRetry={loadAll} />}

      {/* Navigation Tabs */}
      <div className="tabs" role="tablist" style={{ flexWrap: 'wrap' }}>
        {visibleSections.map((sec) => {
          const Icon = sec.icon;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              className={`tab-btn ${activeTab === sec.id ? 'active' : ''}`}
              onClick={() => setActiveTab(sec.id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <Icon size={15} />
              {sec.label}
            </button>
          );
        })}
      </div>

      {loading || !form ? (
        <section className="card">
          <Loading message="Loading settings & configuration..." />
        </section>
      ) : (
        <>
          {/* Section Subtitle Banner */}
          <div style={{ fontSize: 13.5, color: '#5b6b60', marginTop: -6 }}>
            <strong>{activeSection.label}:</strong> {activeSection.desc}
          </div>

          {/* 1. BUSINESS PROFILE */}
          {activeTab === 'business' && (
            <section className="card">
              <div className="card-body">
                <div className="form-grid">
                  <InputField
                    label="Business Name *"
                    name="business_name"
                    value={form.business_name || ''}
                    onChange={(e) => setForm((p) => ({ ...p, business_name: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Owner Name"
                    name="owner_name"
                    value={form.owner_name || ''}
                    onChange={(e) => setForm((p) => ({ ...p, owner_name: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Mobile Number"
                    name="contact_phone"
                    placeholder="+91 98765 43210"
                    value={form.contact_phone || ''}
                    onChange={(e) => setForm((p) => ({ ...p, contact_phone: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Email Address"
                    name="contact_email"
                    type="email"
                    placeholder="contact@dhartiagri.in"
                    value={form.contact_email || ''}
                    onChange={(e) => setForm((p) => ({ ...p, contact_email: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Village / City"
                    name="village_city"
                    value={form.village_city || ''}
                    onChange={(e) => setForm((p) => ({ ...p, village_city: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="State"
                    name="state"
                    value={form.state || ''}
                    onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="PIN Code"
                    name="pin_code"
                    placeholder="6-digit PIN"
                    value={form.pin_code || ''}
                    onChange={(e) => setForm((p) => ({ ...p, pin_code: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Business Logo"
                    name="logo_upload"
                    value={form.business_logo_url ? 'Logo uploaded' : ''}
                    placeholder="Upload PNG/JPG below"
                    readOnly
                  />
                  <InputField
                    label="Business Address"
                    name="office_address"
                    as="textarea"
                    value={form.office_address || ''}
                    onChange={(e) => setForm((p) => ({ ...p, office_address: e.target.value }))}
                    fullWidth
                    disabled={!isAdmin || saving}
                  />
                </div>
                {isAdmin && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 14, flexWrap: 'wrap' }}>
                    {form.business_logo_url && (
                      <img
                        src={form.business_logo_url}
                        alt="Business Logo"
                        style={{ height: 48, borderRadius: 8, border: '1px solid #e3e6de', objectFit: 'contain', padding: 4 }}
                      />
                    )}
                    <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <Upload size={14} /> Upload Logo
                      <input type="file" accept="image/*" hidden onChange={handleLogoUpload} />
                    </label>
                    {form.business_logo_url && (
                      <Button variant="ghost" size="sm" onClick={() => setForm((p) => ({ ...p, business_logo_url: '' }))}>
                        Remove Logo
                      </Button>
                    )}
                  </div>
                )}
                {renderSaveBar('business_profile')}
              </div>
            </section>
          )}

          {/* 2. RENTAL PRICING */}
          {activeTab === 'pricing' && (
            <div className="page" style={{ gap: 18 }}>
              <section className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Effective-Dated Equipment Rental Pricing</h3>
                    <p className="card-subtitle">
                      Updating rates applies only to new bookings. Historical invoices always retain their original rates.
                    </p>
                  </div>
                  {isAdmin && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={Plus}
                      onClick={() => {
                        setEditingPricing(null);
                        setPricingForm({
                          equipment_type: 'tractor_rotavator',
                          equipment_id: '',
                          label: 'Tractor + Rotavator',
                          rate: '',
                          billing_unit: 'hour',
                          effective_from: new Date().toISOString().slice(0, 10),
                          effective_to: '',
                          is_active: true,
                          includes_operator: true,
                          includes_fuel: true,
                          notes: '',
                        });
                        setPricingError('');
                        setPricingOpen(true);
                      }}
                    >
                      Add Pricing Rule
                    </Button>
                  )}
                </div>
                <DataTable
                  columns={[
                    { key: 'label', label: 'Package / Equipment', render: (r) => <b>{r.label}</b> },
                    { key: 'equipment_type', label: 'Type', render: (r) => pretty(r.equipment_type) },
                    { key: 'rate', label: 'Rate', render: (r) => <b>{money(r.rate)} / {r.billing_unit}</b> },
                    {
                      key: 'includes',
                      label: 'Included',
                      render: (r) => {
                        const inc = [];
                        if (r.includes_operator) inc.push('Operator');
                        if (r.includes_fuel) inc.push('Diesel');
                        return inc.length ? inc.join(' + ') : 'Equipment Only';
                      },
                    },
                    { key: 'effective_from', label: 'Effective From', render: (r) => fmtDate(r.effective_from) },
                    { key: 'effective_to', label: 'Effective To', render: (r) => fmtDate(r.effective_to) },
                    { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
                    ...(isAdmin
                      ? [
                          {
                            key: 'actions',
                            label: 'Actions',
                            render: (r) => (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  icon={Pencil}
                                  onClick={() => {
                                    setEditingPricing(r);
                                    setPricingForm({
                                      equipment_type: r.equipment_type,
                                      equipment_id: r.equipment_id ? String(r.equipment_id) : '',
                                      label: r.label,
                                      rate: String(r.rate),
                                      billing_unit: r.billing_unit,
                                      effective_from: fmtDate(r.effective_from),
                                      effective_to: r.effective_to ? fmtDate(r.effective_to) : '',
                                      is_active: Boolean(r.is_active),
                                      includes_operator: Boolean(r.includes_operator),
                                      includes_fuel: Boolean(r.includes_fuel),
                                      notes: r.notes || '',
                                    });
                                    setPricingError('');
                                    setPricingOpen(true);
                                  }}
                                >
                                  Edit
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => handleTogglePricing(r)}>
                                  {r.is_active ? 'Deactivate' : 'Activate'}
                                </Button>
                              </div>
                            ),
                          },
                        ]
                      : []),
                  ]}
                  rows={pricingRules}
                  emptyTitle="No pricing rules configured"
                />
              </section>
            </div>
          )}

          {/* 3. OPERATOR WAGES */}
          {activeTab === 'wages' && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Operator Hourly Wage Configurations</h3>
                  <p className="card-subtitle">
                    Total Wages = Verified Working Hours × Applicable Hourly Wage. Changing rates never alters historical jobs or auto-pays wages.
                  </p>
                </div>
                {isAdmin && (
                  <Button
                    variant="primary"
                    size="sm"
                    icon={Plus}
                    onClick={() => {
                      setWageForm({
                        operator_id: operators[0]?.id ? String(operators[0].id) : '',
                        hourly_wage: '150',
                        effective_from: new Date().toISOString().slice(0, 10),
                        effective_to: '',
                        notes: '',
                      });
                      setWageError('');
                      setWageOpen(true);
                    }}
                  >
                    Set New Wage Rate
                  </Button>
                )}
              </div>
              <DataTable
                columns={[
                  { key: 'operator_name', label: 'Operator', render: (r) => <b>{r.operator_name}</b> },
                  { key: 'hourly_wage', label: 'Hourly Wage', render: (r) => <b>{money(r.hourly_wage)} / hr</b> },
                  { key: 'effective_from', label: 'Effective From', render: (r) => fmtDate(r.effective_from) },
                  { key: 'effective_to', label: 'Effective To', render: (r) => fmtDate(r.effective_to) },
                  { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
                  { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
                  ...(isAdmin
                    ? [
                        {
                          key: 'actions',
                          label: 'Action',
                          render: (r) => (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={async () => {
                                try {
                                  await settingsApi.updateWageRate(r.id, { is_active: !r.is_active });
                                  setWageRates(await settingsApi.listWageRates());
                                  setSuccess(`Wage rate ${r.is_active ? 'deactivated' : 'activated'}.`);
                                } catch (err) {
                                  setError(err?.message || 'Failed to update wage rate status.');
                                }
                              }}
                            >
                              {r.is_active ? 'Deactivate' : 'Activate'}
                            </Button>
                          ),
                        },
                      ]
                    : []),
                ]}
                rows={wageRates}
                emptyTitle="No operator wage configurations yet"
              />
            </section>
          )}

          {/* 4. DEPOSITS & LATE FEES */}
          {activeTab === 'deposits' && (
            <div className="page" style={{ gap: 18 }}>
              <div className="stats-grid kpis-gradient" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                <DashboardCard title="Deposits Collected" value={money(depositSummary?.total_deposits_collected)} helper={`${depositSummary?.total_rentals ?? 0} tool rentals`} icon={IndianRupee} />
                <DashboardCard title="Late Fees Charged" value={money(depositSummary?.total_late_fees)} helper="Documented late returns" icon={History} />
                <DashboardCard title="Damage Deductions" value={money(depositSummary?.total_damage_deductions)} helper="Reason required" icon={Tractor} />
                <DashboardCard title="Refunded Deposits" value={money(depositSummary?.total_refunded)} helper="Returned to farmers" icon={Wallet} />
              </div>

              <section className="card">
                <div className="card-body">
                  <div className="form-grid">
                    <InputField
                      label="Default Security Deposit (₹)"
                      name="default_deposit_amount"
                      type="number"
                      min="0"
                      value={form.default_deposit_amount ?? 1000}
                      onChange={(e) => setForm((p) => ({ ...p, default_deposit_amount: e.target.value }))}
                      disabled={!isAdmin || saving}
                    />
                    <InputField
                      label="Late Return Fee (₹ / day)"
                      name="late_fee_per_day"
                      type="number"
                      min="0"
                      value={form.late_fee_per_day ?? 100}
                      onChange={(e) => setForm((p) => ({ ...p, late_fee_per_day: e.target.value }))}
                      disabled={!isAdmin || saving}
                    />
                    <InputField
                      label="Grace Period (days)"
                      name="grace_period_days"
                      type="number"
                      min="0"
                      max="30"
                      value={form.grace_period_days ?? 0}
                      onChange={(e) => setForm((p) => ({ ...p, grace_period_days: e.target.value }))}
                      disabled={!isAdmin || saving}
                    />
                    <InputField
                      label="Applicable Billing Unit"
                      name="deposit_billing_unit"
                      as="select"
                      options={[
                        { value: 'day', label: 'Per Day' },
                        { value: 'hour', label: 'Per Hour' },
                        { value: 'booking', label: 'Per Booking' },
                      ]}
                      value={form.deposit_billing_unit || 'day'}
                      onChange={(e) => setForm((p) => ({ ...p, deposit_billing_unit: e.target.value }))}
                      disabled={!isAdmin || saving}
                    />
                    <InputField
                      label="Damage Deduction Rules"
                      name="damage_deduction_rules"
                      as="textarea"
                      value={form.damage_deduction_rules || ''}
                      onChange={(e) => setForm((p) => ({ ...p, damage_deduction_rules: e.target.value }))}
                      fullWidth
                      disabled={!isAdmin || saving}
                    />
                    <InputField
                      label="Refund Rules"
                      name="refund_rules"
                      as="textarea"
                      value={form.refund_rules || ''}
                      onChange={(e) => setForm((p) => ({ ...p, refund_rules: e.target.value }))}
                      fullWidth
                      disabled={!isAdmin || saving}
                    />
                  </div>
                  {renderSaveBar('deposits_late_fees')}
                </div>
              </section>
            </div>
          )}

          {/* 5. PAYMENT CONFIGURATION */}
          {activeTab === 'payments' && (
            <section className="card">
              <div className="card-body">
                <div className="form-grid">
                  <InputField
                    label="Business UPI ID"
                    name="upi_id"
                    placeholder="dhartiagri@upi"
                    value={form.upi_id || ''}
                    onChange={(e) => setForm((p) => ({ ...p, upi_id: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="UPI Display Name"
                    name="upi_display_name"
                    value={form.upi_display_name || ''}
                    onChange={(e) => setForm((p) => ({ ...p, upi_display_name: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Default Due Period (days)"
                    name="default_due_days"
                    type="number"
                    min="0"
                    max="365"
                    value={form.default_due_days ?? 15}
                    onChange={(e) => setForm((p) => ({ ...p, default_due_days: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Reminder Interval (days)"
                    name="reminder_interval_days"
                    type="number"
                    min="1"
                    max="90"
                    value={form.reminder_interval_days ?? 7}
                    onChange={(e) => setForm((p) => ({ ...p, reminder_interval_days: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 20, flexWrap: 'wrap', padding: '6px 0' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={(form.supported_payment_methods || []).includes('cash')}
                        onChange={() => togglePaymentMethod('cash')}
                        disabled={!isAdmin || saving}
                      />
                      Accept Cash Payments
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={(form.supported_payment_methods || []).includes('upi')}
                        onChange={() => togglePaymentMethod('upi')}
                        disabled={!isAdmin || saving}
                      />
                      Accept UPI Payments (Manual verification required)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(form.reminder_enabled)}
                        onChange={(e) => setForm((p) => ({ ...p, reminder_enabled: e.target.checked }))}
                        disabled={!isAdmin || saving}
                      />
                      Enable Payment Reminder Tracking
                    </label>
                  </div>
                  <InputField
                    label="Payment Instructions"
                    name="payment_instructions"
                    as="textarea"
                    value={form.payment_instructions || ''}
                    onChange={(e) => setForm((p) => ({ ...p, payment_instructions: e.target.value }))}
                    fullWidth
                    disabled={!isAdmin || saving}
                  />
                </div>
                <p style={{ marginTop: 10, fontSize: 12.5, color: '#96610a' }}>
                  Note: No live payment gateway is connected. UPI transactions remain pending until verified by authorized staff.
                </p>
                {renderSaveBar('payment_configuration')}
              </div>
            </section>
          )}

          {/* 6. INVOICE CONFIGURATION */}
          {activeTab === 'invoices' && (
            <section className="card">
              <div className="card-body">
                <div className="form-grid">
                  <InputField
                    label="Invoice Prefix"
                    name="invoice_prefix"
                    value={form.invoice_prefix || 'INV'}
                    onChange={(e) => setForm((p) => ({ ...p, invoice_prefix: e.target.value.toUpperCase() }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Next Sequence Number"
                    name="invoice_next_sequence"
                    type="number"
                    min="1"
                    value={form.invoice_next_sequence ?? 1}
                    onChange={(e) => setForm((p) => ({ ...p, invoice_next_sequence: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="PDF Invoice Format"
                    name="pdf_invoice_format"
                    as="select"
                    options={[
                      { value: 'standard', label: 'Standard A4' },
                      { value: 'compact', label: 'Compact Receipt' },
                      { value: 'detailed', label: 'Detailed Itemized' },
                    ]}
                    value={form.pdf_invoice_format || 'standard'}
                    onChange={(e) => setForm((p) => ({ ...p, pdf_invoice_format: e.target.value }))}
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="Default Tax % (Off for Farming Rentals)"
                    name="default_tax_pct"
                    type="number"
                    min="0"
                    max="28"
                    step="0.5"
                    value={form.default_tax_pct ?? 0}
                    onChange={(e) => setForm((p) => ({ ...p, default_tax_pct: e.target.value }))}
                    disabled={!isAdmin || saving || !form.tax_enabled}
                  />
                  <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 20, flexWrap: 'wrap', padding: '6px 0' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(form.show_business_details)}
                        onChange={(e) => setForm((p) => ({ ...p, show_business_details: e.target.checked }))}
                        disabled={!isAdmin || saving}
                      />
                      Display Business Details
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(form.show_business_logo)}
                        onChange={(e) => setForm((p) => ({ ...p, show_business_logo: e.target.checked }))}
                        disabled={!isAdmin || saving}
                      />
                      Display Business Logo
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(form.tax_enabled)}
                        onChange={(e) => setForm((p) => ({ ...p, tax_enabled: e.target.checked }))}
                        disabled={!isAdmin || saving}
                      />
                      Enable Controlled Tax (Non-exempt services only)
                    </label>
                  </div>
                  <InputField
                    label="Invoice Footer Message"
                    name="invoice_footer_message"
                    as="textarea"
                    value={form.invoice_footer_message || ''}
                    onChange={(e) => setForm((p) => ({ ...p, invoice_footer_message: e.target.value }))}
                    fullWidth
                    disabled={!isAdmin || saving}
                  />
                  <InputField
                    label="GST Exemption Note"
                    name="gst_exempt_note"
                    as="textarea"
                    value={form.gst_exempt_note || ''}
                    onChange={(e) => setForm((p) => ({ ...p, gst_exempt_note: e.target.value }))}
                    fullWidth
                    disabled={!isAdmin || saving}
                  />
                </div>
                {renderSaveBar('invoice_configuration')}
              </div>
            </section>
          )}

          {/* 7. SUBSIDY MANAGEMENT */}
          {activeTab === 'subsidy' && (
            <div className="page" style={{ gap: 18 }}>
              <section className="card">
                <div className="card-body">
                  <div className="form-grid">
                    <InputField
                      label="Default Harvester Subsidy Percentage (%)"
                      name="default_subsidy_pct"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={form.default_subsidy_pct ?? 40}
                      onChange={(e) => setForm((p) => ({ ...p, default_subsidy_pct: e.target.value }))}
                      disabled={!isAdmin || saving}
                    />
                  </div>
                  {renderSaveBar('subsidy_management')}
                </div>
              </section>
              <SubsidyPanel />
            </div>
          )}

          {/* 8. USER & ROLE MANAGEMENT (Admin Only) */}
          {activeTab === 'users' && isAdmin && (
            <section className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">System Users &amp; Permissions ({users.length})</h3>
                  <p className="card-subtitle">Passwords are never displayed. Permissions are enforced server-side on every API call.</p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  icon={Plus}
                  onClick={() => {
                    setEditingUser(null);
                    setUserForm({ name: '', email: '', phone: '', role: 'manager', password: '', is_active: true });
                    setUserError('');
                    setUserOpen(true);
                  }}
                >
                  Add User
                </Button>
              </div>
              <DataTable
                columns={[
                  { key: 'name', label: 'Name', render: (r) => <b>{r.name}</b> },
                  { key: 'email', label: 'Email', render: (r) => r.email || '—' },
                  { key: 'phone', label: 'Phone' },
                  { key: 'role', label: 'Role', render: (r) => pretty(r.role) },
                  { key: 'is_active', label: 'Status', render: (r) => <StatusBadge status={r.is_active ? 'active' : 'inactive'} /> },
                  { key: 'created_at', label: 'Created', render: (r) => fmtDate(r.created_at) },
                  {
                    key: 'actions',
                    label: 'Actions',
                    render: (r) => (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Button
                          variant="outline"
                          size="sm"
                          icon={Pencil}
                          onClick={() => {
                            setEditingUser(r);
                            setUserForm({
                              name: r.name,
                              email: r.email || '',
                              phone: r.phone || '',
                              role: r.role,
                              password: '',
                              is_active: Boolean(r.is_active),
                            });
                            setUserError('');
                            setUserOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={KeyRound}
                          onClick={() => {
                            setResetTarget(r);
                            setNewPassword('');
                            setResetError('');
                            setResetOpen(true);
                          }}
                        >
                          Reset PW
                        </Button>
                      </div>
                    ),
                  },
                ]}
                rows={users}
                emptyTitle="No users found"
              />
            </section>
          )}

          {/* 9. AUDIT LOGS (Admin Only) */}
          {activeTab === 'audit' && isAdmin && (
            <section className="card">
              <div className="card-header" style={{ flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h3 className="card-title">System Audit Logs ({auditLogs.length})</h3>
                  <p className="card-subtitle">Read-only backend log of configuration, pricing, wage, and user changes.</p>
                </div>
                <div className="filter-bar" style={{ flexWrap: 'wrap' }}>
                  <InputField
                    name="audit_module"
                    placeholder="Module (e.g. rental_pricing)"
                    value={auditFilters.module}
                    onChange={(e) => setAuditFilters((p) => ({ ...p, module: e.target.value }))}
                  />
                  <InputField
                    name="audit_user"
                    placeholder="User name..."
                    value={auditFilters.performed_by}
                    onChange={(e) => setAuditFilters((p) => ({ ...p, performed_by: e.target.value }))}
                  />
                  <InputField
                    name="audit_from"
                    type="date"
                    value={auditFilters.from_date}
                    onChange={(e) => setAuditFilters((p) => ({ ...p, from_date: e.target.value }))}
                  />
                  <Button variant="primary" size="sm" onClick={loadAudit}>
                    Filter Logs
                  </Button>
                </div>
              </div>
              <DataTable
                columns={[
                  { key: 'created_at', label: 'Timestamp', render: (r) => r.created_at ? String(r.created_at).replace('T', ' ').slice(0, 16) : '—' },
                  { key: 'module', label: 'Module', render: (r) => pretty(r.module) },
                  { key: 'action', label: 'Action', render: (r) => pretty(r.action) },
                  { key: 'performed_by_name', label: 'Performed By', render: (r) => r.performed_by_name || 'System' },
                  { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
                  {
                    key: 'changes',
                    label: 'Changes',
                    render: (r) => (
                      <span style={{ fontSize: 12, color: '#4f5e53' }}>
                        {r.new_values ? JSON.stringify(r.new_values).slice(0, 120) : '—'}
                      </span>
                    ),
                  },
                ]}
                rows={auditLogs}
                emptyTitle="No audit logs recorded yet"
              />
            </section>
          )}
        </>
      )}

      {/* Add/Edit Pricing Rule Modal */}
      <Modal
        isOpen={pricingOpen}
        title={editingPricing ? 'Edit Rental Pricing Rule' : 'Add Rental Pricing Rule'}
        onClose={() => setPricingOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setPricingOpen(false)}>Cancel</Button>
            <Button type="submit" form="pricing-rule-form" variant="primary">Save Rule</Button>
          </>
        }
      >
        <form id="pricing-rule-form" onSubmit={handleSavePricing} noValidate>
          {pricingError && <div style={{ marginBottom: 12 }}><ErrorBanner message={pricingError} onClose={() => setPricingError('')} /></div>}
          <div className="form-grid">
            <InputField
              label="Equipment Type *"
              name="pr_type"
              as="select"
              options={EQUIPMENT_TYPE_OPTIONS}
              value={pricingForm.equipment_type}
              onChange={(e) => setPricingForm((p) => ({ ...p, equipment_type: e.target.value }))}
            />
            <InputField
              label="Specific Machine (Optional)"
              name="pr_eq"
              as="select"
              placeholder="All of this type"
              options={equipmentList.map((e) => ({ value: String(e.id), label: e.name }))}
              value={pricingForm.equipment_id}
              onChange={(e) => setPricingForm((p) => ({ ...p, equipment_id: e.target.value }))}
            />
            <InputField
              label="Display Label *"
              name="pr_label"
              value={pricingForm.label}
              onChange={(e) => setPricingForm((p) => ({ ...p, label: e.target.value }))}
            />
            <InputField
              label="Rate (₹) *"
              name="pr_rate"
              type="number"
              min="1"
              step="0.01"
              value={pricingForm.rate}
              onChange={(e) => setPricingForm((p) => ({ ...p, rate: e.target.value }))}
            />
            <InputField
              label="Billing Unit *"
              name="pr_unit"
              as="select"
              options={BILLING_UNIT_OPTIONS}
              value={pricingForm.billing_unit}
              onChange={(e) => setPricingForm((p) => ({ ...p, billing_unit: e.target.value }))}
            />
            <InputField
              label="Effective From *"
              name="pr_from"
              type="date"
              value={pricingForm.effective_from}
              onChange={(e) => setPricingForm((p) => ({ ...p, effective_from: e.target.value }))}
            />
            <InputField
              label="Effective To (Optional)"
              name="pr_to"
              type="date"
              value={pricingForm.effective_to}
              onChange={(e) => setPricingForm((p) => ({ ...p, effective_to: e.target.value }))}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, paddingTop: 18 }}>
              <label style={{ display: 'flex', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={pricingForm.includes_operator} onChange={(e) => setPricingForm((p) => ({ ...p, includes_operator: e.target.checked }))} />
                Includes Operator
              </label>
              <label style={{ display: 'flex', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={pricingForm.includes_fuel} onChange={(e) => setPricingForm((p) => ({ ...p, includes_fuel: e.target.checked }))} />
                Includes Diesel
              </label>
            </div>
            <InputField
              label="Notes"
              name="pr_notes"
              as="textarea"
              fullWidth
              value={pricingForm.notes}
              onChange={(e) => setPricingForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      {/* Add Operator Wage Rate Modal */}
      <Modal
        isOpen={wageOpen}
        title="Set New Operator Wage Rate"
        onClose={() => setWageOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setWageOpen(false)}>Cancel</Button>
            <Button type="submit" form="wage-rate-form" variant="primary">Save Wage Rate</Button>
          </>
        }
      >
        <form id="wage-rate-form" onSubmit={handleSaveWage} noValidate>
          {wageError && <div style={{ marginBottom: 12 }}><ErrorBanner message={wageError} onClose={() => setWageError('')} /></div>}
          <div className="form-grid">
            <InputField
              label="Operator *"
              name="wr_op"
              as="select"
              options={operators.map((o) => ({ value: String(o.id), label: o.name }))}
              value={wageForm.operator_id}
              onChange={(e) => setWageForm((p) => ({ ...p, operator_id: e.target.value }))}
            />
            <InputField
              label="Hourly Wage (₹) *"
              name="wr_wage"
              type="number"
              min="1"
              step="0.01"
              value={wageForm.hourly_wage}
              onChange={(e) => setWageForm((p) => ({ ...p, hourly_wage: e.target.value }))}
            />
            <InputField
              label="Effective From *"
              name="wr_from"
              type="date"
              value={wageForm.effective_from}
              onChange={(e) => setWageForm((p) => ({ ...p, effective_from: e.target.value }))}
            />
            <InputField
              label="Effective To (Optional)"
              name="wr_to"
              type="date"
              value={wageForm.effective_to}
              onChange={(e) => setWageForm((p) => ({ ...p, effective_to: e.target.value }))}
            />
            <InputField
              label="Reason / Notes"
              name="wr_notes"
              as="textarea"
              fullWidth
              value={wageForm.notes}
              onChange={(e) => setWageForm((p) => ({ ...p, notes: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      {/* Add/Edit User Modal */}
      <Modal
        isOpen={userOpen}
        title={editingUser ? 'Edit User & Role' : 'Add New User'}
        onClose={() => setUserOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setUserOpen(false)}>Cancel</Button>
            <Button type="submit" form="user-mgmt-form" variant="primary">Save User</Button>
          </>
        }
      >
        <form id="user-mgmt-form" onSubmit={handleSaveUser} noValidate>
          {userError && <div style={{ marginBottom: 12 }}><ErrorBanner message={userError} onClose={() => setUserError('')} /></div>}
          <div className="form-grid">
            <InputField label="Full Name *" name="u_name" value={userForm.name} onChange={(e) => setUserForm((p) => ({ ...p, name: e.target.value }))} />
            <InputField label="Mobile Number *" name="u_phone" value={userForm.phone} onChange={(e) => setUserForm((p) => ({ ...p, phone: e.target.value }))} />
            <InputField label="Email" name="u_email" type="email" value={userForm.email} onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))} />
            <InputField label="Role *" name="u_role" as="select" options={ROLE_OPTIONS} value={userForm.role} onChange={(e) => setUserForm((p) => ({ ...p, role: e.target.value }))} />
            {!editingUser && (
              <InputField
                label="Initial Password (min 8 chars) *"
                name="u_pw"
                type="password"
                value={userForm.password}
                onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
                fullWidth
              />
            )}
            {editingUser && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, gridColumn: '1 / -1' }}>
                <input type="checkbox" checked={userForm.is_active} onChange={(e) => setUserForm((p) => ({ ...p, is_active: e.target.checked }))} />
                Account Active
              </label>
            )}
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        isOpen={resetOpen}
        title={`Reset Password — ${resetTarget?.name || ''}`}
        onClose={() => setResetOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button type="submit" form="reset-pw-form" variant="primary">Reset Password</Button>
          </>
        }
      >
        <form id="reset-pw-form" onSubmit={handleResetPassword} noValidate>
          {resetError && <div style={{ marginBottom: 12 }}><ErrorBanner message={resetError} onClose={() => setResetError('')} /></div>}
          <InputField
            label="New Password (min 8 characters) *"
            name="reset_pw"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            fullWidth
          />
        </form>
      </Modal>
    </div>
  );
}
