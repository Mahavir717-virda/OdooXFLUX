import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Mic, Pencil, Plus, RefreshCw, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import FarmerGroupsPanel from '../components/FarmerGroupsPanel';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { API_BASE_URL, farmersApi, villagesApi } from '../services/api';

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  password: '',
  village_id: '',
  land_area: '',
  address: '',
  status: 'Active',
  whatsapp_opt_in: false,
  preferred_language: 'hi',
};

function getFarmerId(row) {
  return row?.id ?? row?._id;
}

function getVillageId(v) {
  return v?.id ?? v?._id;
}

export default function Farmers() {
  const [activeTab, setActiveTab] = useState('farmers');
  const [farmers, setFarmers] = useState([]);
  const [villages, setVillages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [villageFilter, setVillageFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingFarmer, setEditingFarmer] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [viewingFarmer, setViewingFarmer] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);

  const villageMap = useMemo(() => {
    const map = new Map();
    villages.forEach((v) => {
      map.set(String(getVillageId(v)), v);
    });
    return map;
  }, [villages]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [farmerList, villageList] = await Promise.all([
        farmersApi.list(),
        villagesApi.list().catch(() => []),
      ]);
      setFarmers(farmerList);
      setVillages(villageList);
    } catch (err) {
      setError(err?.message || 'Failed to load farmers.');
      setFarmers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([farmersApi.list(), villagesApi.list().catch(() => [])])
      .then(([farmerList, villageList]) => {
        if (!active) return;
        setFarmers(farmerList);
        setVillages(villageList);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load farmers.');
        setFarmers([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredFarmers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return farmers.filter((farmer) => {
      const vId = String(farmer.village_id ?? farmer.village?.id ?? '');
      if (villageFilter && vId !== villageFilter) return false;
      if (!query) return true;
      const villageName =
        farmer.village_name ||
        farmer.village?.name ||
        villageMap.get(vId)?.name ||
        '';
      return (
        String(farmer.name || '').toLowerCase().includes(query) ||
        String(farmer.phone || '').toLowerCase().includes(query) ||
        String(farmer.email || '').toLowerCase().includes(query) ||
        villageName.toLowerCase().includes(query)
      );
    });
  }, [farmers, search, villageFilter, villageMap]);

  const openAddModal = () => {
    setEditingFarmer(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (farmer) => {
    setEditingFarmer(farmer);
    setForm({
      name: farmer.name || '',
      phone: farmer.phone || '',
      email: farmer.email || '',
      village_id: String(farmer.village_id ?? farmer.village?.id ?? ''),
      land_area: farmer.land_area ?? farmer.landArea ?? '',
      address: farmer.address || '',
      status: farmer.status || 'Active',
      whatsapp_opt_in: Boolean(farmer.whatsapp_opt_in),
      preferred_language: farmer.preferred_language === 'en' ? 'en' : 'hi',
    });
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openViewModal = async (farmer) => {
    setViewingFarmer(farmer);
    const id = getFarmerId(farmer);
    if (!id) return;
    setViewLoading(true);
    try {
      const detail = await farmersApi.getById(id);
      if (detail) setViewingFarmer(detail);
    } catch {
      // Keep the row summary already shown
    } finally {
      setViewLoading(false);
    }
  };

  const openWebVoiceAssistant = (farmer) => {
    const apiUrl = new URL(API_BASE_URL, window.location.origin);
    apiUrl.pathname = `${apiUrl.pathname.replace(/\/+$/, '')}/voice/test`;
    if (farmer.phone) apiUrl.searchParams.set('phone', farmer.phone);
    window.open(apiUrl.toString(), '_blank', 'noopener,noreferrer');
  };

  const validateForm = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Farmer name is required.';
    if (!form.phone.trim()) {
      errors.phone = 'Phone number is required.';
    } else if (form.phone.replace(/[^\d]/g, '').length < 10) {
      errors.phone = 'Enter a valid phone number (at least 10 digits).';
    }
    if (!editingFarmer && (!form.password || form.password.length < 6)) {
      errors.password = 'Initial password must be at least 6 characters.';
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Enter a valid email address.';
    }
    if (form.land_area !== '' && Number(form.land_area) < 0) {
      errors.land_area = 'Land area cannot be negative.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (formError) setFormError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim() || undefined,
      password: !editingFarmer ? form.password : undefined,
      village_id: form.village_id || undefined,
      land_area: form.land_area === '' ? undefined : Number(form.land_area),
      address: form.address.trim() || undefined,
      status: form.status,
      whatsapp_opt_in: Boolean(form.whatsapp_opt_in),
      preferred_language: form.preferred_language === 'en' ? 'en' : 'hi',
    };

    try {
      if (editingFarmer) {
        await farmersApi.update(getFarmerId(editingFarmer), payload);
        setSuccess('Farmer updated successfully.');
      } else {
        await farmersApi.create(payload);
        setSuccess('Farmer added successfully.');
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Failed to save farmer.');
    } finally {
      setSubmitting(false);
    }
  };

  const resolveVillageInfo = (farmer) => {
    const vId = String(farmer?.village_id ?? farmer?.village?.id ?? '');
    const fromMap = villageMap.get(vId);
    return {
      name: farmer?.village_name || farmer?.village?.name || fromMap?.name || '—',
      taluka: farmer?.village?.taluka || fromMap?.taluka || '—',
      district: farmer?.village?.district || fromMap?.district || '—',
    };
  };

  const columns = [
    { key: 'name', label: 'Farmer Name' },
    { key: 'phone', label: 'Phone' },
    {
      key: 'village',
      label: 'Village',
      render: (row) => resolveVillageInfo(row).name,
    },
    {
      key: 'land_area',
      label: 'Land (Acres)',
      render: (row) => row.land_area ?? row.landArea ?? '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Active'} />,
    },
    {
      key: 'whatsapp_opt_in',
      label: 'WhatsApp',
      render: (row) => (
        <StatusBadge
          status={row.whatsapp_opt_in ? `Opted In (${String(row.preferred_language || 'hi').toUpperCase()})` : 'Opted Out'}
          variant={row.whatsapp_opt_in ? 'success' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            title="View details"
            aria-label={`View ${row.name}`}
            onClick={() => openViewModal(row)}
          >
            <Eye size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Edit farmer"
            aria-label={`Edit ${row.name}`}
            onClick={() => openEditModal(row)}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Start browser voice assistant"
            aria-label={`Start web voice assistant for ${row.name}`}
            onClick={() => openWebVoiceAssistant(row)}
          >
            <Mic size={15} />
          </button>
        </div>
      ),
    },
  ];

  const villageOptions = villages.map((v) => ({
    value: String(getVillageId(v)),
    label: v.district ? `${v.name} (${v.district})` : v.name,
  }));

  const viewedVillage = viewingFarmer ? resolveVillageInfo(viewingFarmer) : null;

  return (
    <div className="page">
      <PageHeader
        title="Farmers"
        description="Manage farmer profiles, contact details, land area, and village mapping."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadData} disabled={loading}>
              Refresh
            </Button>
            <Button variant="primary" icon={Plus} onClick={openAddModal}>
              Add Farmer
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadData} />}

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'farmers' ? 'active' : ''}`}
          onClick={() => setActiveTab('farmers')}
        >
          Farmers ({farmers.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'groups' ? 'active' : ''}`}
          onClick={() => setActiveTab('groups')}
        >
          Farmer Groups
        </button>
      </div>

      {activeTab === 'farmers' ? (
      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchFarmer"
              placeholder="Search by name, phone, or village..."
              className="filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <InputField
              name="villageFilter"
              as="select"
              placeholder="All Villages"
              options={villageOptions}
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={filteredFarmers}
          loading={loading}
          error={error && loading ? error : null}
          onRetry={loadData}
          emptyIcon={Users}
          emptyTitle="No farmers found"
          emptyDescription={
            search || villageFilter
              ? 'No farmers match your current search or filter.'
              : 'Click "Add Farmer" to register the first farmer.'
          }
        />
      </section>
      ) : (
        <FarmerGroupsPanel farmers={farmers} villages={villages} />
      )}

      <Modal
        isOpen={formOpen}
        title={editingFarmer ? 'Edit Farmer' : 'Add Farmer'}
        subtitle="Fields marked with * are required."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="farmer-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingFarmer ? 'Update Farmer' : 'Save Farmer'}
            </Button>
          </>
        }
      >
        <form id="farmer-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Full Name"
              name="name"
              value={form.name}
              onChange={handleFieldChange}
              error={fieldErrors.name}
              placeholder="Enter farmer name"
              required
              disabled={submitting}
            />
            <InputField
              label="Phone Number"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={handleFieldChange}
              error={fieldErrors.phone}
              placeholder="e.g. 9876543210"
              required
              disabled={submitting}
            />
            <InputField
              label="Email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleFieldChange}
              error={fieldErrors.email}
              placeholder="Optional email address"
              disabled={submitting || Boolean(editingFarmer)}
            />
            {!editingFarmer && (
              <InputField
                label="Initial Password"
                name="password"
                type="password"
                value={form.password}
                onChange={handleFieldChange}
                error={fieldErrors.password}
                placeholder="Min 6 characters for login account"
                required
                disabled={submitting}
              />
            )}
            <InputField
              label="Village"
              name="village_id"
              as="select"
              placeholder="Select village"
              options={villageOptions}
              value={form.village_id}
              onChange={handleFieldChange}
              disabled={submitting}
            />
            <InputField
              label="Land Area (Acres)"
              name="land_area"
              type="number"
              min="0"
              step="0.1"
              value={form.land_area}
              onChange={handleFieldChange}
              error={fieldErrors.land_area}
              placeholder="0.0"
              disabled={submitting}
            />
            <InputField
              label="Status"
              name="status"
              as="select"
              options={['Active', 'Inactive']}
              value={form.status}
              onChange={handleFieldChange}
              disabled={submitting}
            />
            <InputField
              label="WhatsApp Language"
              name="preferred_language"
              as="select"
              options={[
                { value: 'hi', label: 'Hindi (हिन्दी)' },
                { value: 'en', label: 'English' },
              ]}
              value={form.preferred_language}
              onChange={handleFieldChange}
              disabled={submitting}
            />
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  name="whatsapp_opt_in"
                  checked={Boolean(form.whatsapp_opt_in)}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, whatsapp_opt_in: e.target.checked }))
                  }
                  disabled={submitting}
                />
                <span>Farmer has opted in to receive WhatsApp notifications</span>
              </label>
            </div>
            <InputField
              label="Address / Landmark"
              name="address"
              as="textarea"
              value={form.address}
              onChange={handleFieldChange}
              placeholder="Field or residence address"
              fullWidth
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(viewingFarmer)}
        title="Farmer Details"
        subtitle={viewLoading ? 'Refreshing details...' : 'Profile and village information'}
        onClose={() => setViewingFarmer(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setViewingFarmer(null)}>
              Close
            </Button>
            {viewingFarmer && (
              <Button
                variant="primary"
                icon={Pencil}
                onClick={() => {
                  const target = viewingFarmer;
                  setViewingFarmer(null);
                  openEditModal(target);
                }}
              >
                Edit Farmer
              </Button>
            )}
          </>
        }
      >
        {viewingFarmer && (
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">Full Name</span>
              <span className="detail-value">{viewingFarmer.name || '—'}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Status</span>
              <span className="detail-value">
                <StatusBadge status={viewingFarmer.status || 'Active'} />
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Phone</span>
              <span className="detail-value">{viewingFarmer.phone || '—'}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Email</span>
              <span className="detail-value">{viewingFarmer.email || '—'}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Village</span>
              <span className="detail-value">{viewedVillage?.name}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Taluka / District</span>
              <span className="detail-value">
                {viewedVillage?.taluka} / {viewedVillage?.district}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">Land Area</span>
              <span className="detail-value">
                {viewingFarmer.land_area ?? viewingFarmer.landArea ?? '—'} acres
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">WhatsApp Consent</span>
              <span className="detail-value">
                <StatusBadge
                  status={viewingFarmer.whatsapp_opt_in ? `Opted In (${String(viewingFarmer.preferred_language || 'hi').toUpperCase()})` : 'Opted Out'}
                  variant={viewingFarmer.whatsapp_opt_in ? 'success' : 'neutral'}
                />
              </span>
            </div>
            <div className="detail-item detail-item-full">
              <span className="detail-label">Address</span>
              <span className="detail-value">{viewingFarmer.address || '—'}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
