import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import InputField from '../components/InputField';
import Button from '../components/Button';
import Loading from '../components/Loading';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { API_BASE_URL, settingsApi } from '../services/api';

const RATE_ORDER = [
  ['tractor_rotavator', 'Tractor + Rotavator', 'hour'],
  ['seed_drill', 'Seed Drill', 'acre'],
  ['combine_harvester', 'Combine Harvester', 'acre'],
  ['straw_reaper', 'Straw Reaper', 'acre'],
  ['small_tools', 'Small Tools', 'day'],
];

export default function Settings() {
  const { role } = useAuth();
  const canEdit = role === ROLES.ADMIN;

  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await settingsApi.get();
      setForm(data);
    } catch (err) {
      setError(err?.message || 'Failed to load business settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    settingsApi
      .get()
      .then((data) => {
        if (active) setForm(data);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load business settings.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const updateRate = (key, label, unit, rawValue) => {
    setForm((prev) => ({
      ...prev,
      default_rates: {
        ...(prev?.default_rates || {}),
        [key]: {
          label,
          unit: prev?.default_rates?.[key]?.unit || unit,
          rate: rawValue,
        },
      },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit || !form) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await settingsApi.update(form);
      setForm(updated);
      setSuccess('Business settings and default rental rates saved successfully.');
    } catch (err) {
      setError(err?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Settings"
        description="Configure business details, invoice defaults, and rental package rates."
        actions={
          <Button variant="outline" icon={RefreshCw} onClick={loadSettings} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && <ErrorBanner message={error} onRetry={loadSettings} />}

      {loading || !form ? (
        <section className="card">
          <Loading message="Loading settings..." />
        </section>
      ) : (
        <form onSubmit={handleSave} className="page" style={{ gap: 18 }}>
          <div className="grid-2">
            <section className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Business Profile &amp; Invoice Terms</h3>
                  <p className="card-subtitle">Shown on printable and downloadable PDF invoices</p>
                </div>
              </div>
              <div className="card-body">
                <div className="form-grid">
                  <InputField
                    label="Business Name"
                    name="business_name"
                    value={form.business_name || ''}
                    onChange={(e) => setForm((p) => ({ ...p, business_name: e.target.value }))}
                    disabled={!canEdit || saving}
                    fullWidth
                  />
                  <InputField
                    label="Contact Phone"
                    name="contact_phone"
                    placeholder="+91 98765 43210"
                    value={form.contact_phone || ''}
                    onChange={(e) => setForm((p) => ({ ...p, contact_phone: e.target.value }))}
                    disabled={!canEdit || saving}
                  />
                  <InputField
                    label="Email Address"
                    name="contact_email"
                    type="email"
                    placeholder="contact@dhartiagri.in"
                    value={form.contact_email || ''}
                    onChange={(e) => setForm((p) => ({ ...p, contact_email: e.target.value }))}
                    disabled={!canEdit || saving}
                  />
                  <InputField
                    label="Default Due Days"
                    name="default_due_days"
                    type="number"
                    min="0"
                    max="365"
                    value={form.default_due_days ?? 15}
                    onChange={(e) => setForm((p) => ({ ...p, default_due_days: e.target.value }))}
                    disabled={!canEdit || saving}
                  />
                  <InputField
                    label="Office Address"
                    name="office_address"
                    as="textarea"
                    placeholder="Business address"
                    value={form.office_address || ''}
                    onChange={(e) => setForm((p) => ({ ...p, office_address: e.target.value }))}
                    fullWidth
                    disabled={!canEdit || saving}
                  />
                  <InputField
                    label="Payment Instructions"
                    name="payment_instructions"
                    as="textarea"
                    value={form.payment_instructions || ''}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, payment_instructions: e.target.value }))
                    }
                    fullWidth
                    disabled={!canEdit || saving}
                  />
                  <InputField
                    label="GST Exemption Note"
                    name="gst_exempt_note"
                    as="textarea"
                    value={form.gst_exempt_note || ''}
                    onChange={(e) => setForm((p) => ({ ...p, gst_exempt_note: e.target.value }))}
                    fullWidth
                    disabled={!canEdit || saving}
                  />
                </div>
              </div>
            </section>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <section className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">Default Rental Rates (GST Exempt)</h3>
                    <p className="card-subtitle">
                      Used automatically for invoice generation when no override rate exists
                    </p>
                  </div>
                </div>
                <div className="card-body">
                  <div className="form-grid">
                    {RATE_ORDER.map(([key, label, unit]) => (
                      <InputField
                        key={key}
                        label={`${label} (₹ / ${form.default_rates?.[key]?.unit || unit})`}
                        name={`rate_${key}`}
                        type="number"
                        min="0"
                        step="1"
                        value={form.default_rates?.[key]?.rate ?? ''}
                        onChange={(e) => updateRate(key, label, unit, e.target.value)}
                        disabled={!canEdit || saving}
                      />
                    ))}
                  </div>
                  {canEdit && (
                    <div className="form-footer" style={{ marginTop: 18 }}>
                      <Button type="submit" variant="primary" icon={Save} disabled={saving}>
                        {saving ? 'Saving...' : 'Save Settings'}
                      </Button>
                    </div>
                  )}
                </div>
              </section>

              <section className="card">
                <div className="card-header">
                  <div>
                    <h3 className="card-title">API Configuration</h3>
                    <p className="card-subtitle">Configured via Vite environment variable</p>
                  </div>
                </div>
                <div className="card-body">
                  <div className="form-grid">
                    <InputField
                      label="Backend Base URL (VITE_API_BASE_URL)"
                      name="apiBaseUrl"
                      value={API_BASE_URL}
                      readOnly
                      fullWidth
                    />
                    <InputField label="Default Currency" name="currency" value="INR (₹)" readOnly />
                    <InputField label="Area Unit" name="areaUnit" value="Acres" readOnly />
                  </div>
                </div>
              </section>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
