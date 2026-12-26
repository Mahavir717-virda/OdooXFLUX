import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapPin, Pencil, Plus, RefreshCw, Users } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { villagesApi } from '../services/api';

const EMPTY_FORM = {
  name: '',
  taluka: '',
  district: '',
  pincode: '',
  distance_km: '',
  status: 'Active',
};

function getVillageId(row) {
  return row?.id ?? row?._id;
}

export default function Villages() {
  const [villages, setVillages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingVillage, setEditingVillage] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [selectedVillage, setSelectedVillage] = useState(null);
  const [villageFarmers, setVillageFarmers] = useState([]);
  const [farmersLoading, setFarmersLoading] = useState(false);
  const [farmersError, setFarmersError] = useState('');

  const loadVillages = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await villagesApi.list();
      setVillages(list);
    } catch (err) {
      setError(err?.message || 'Failed to load villages.');
      setVillages([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    villagesApi
      .list()
      .then((list) => {
        if (active) setVillages(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load villages.');
        setVillages([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredVillages = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return villages;
    return villages.filter(
      (v) =>
        String(v.name || '').toLowerCase().includes(query) ||
        String(v.taluka || '').toLowerCase().includes(query) ||
        String(v.district || '').toLowerCase().includes(query)
    );
  }, [villages, search]);

  const openAddModal = () => {
    setEditingVillage(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (village) => {
    setEditingVillage(village);
    setForm({
      name: village.name || '',
      taluka: village.taluka || '',
      district: village.district || '',
      pincode: village.pincode || '',
      distance_km: village.distance_km ?? village.distanceKm ?? '',
      status: village.status || 'Active',
    });
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openVillageFarmers = async (village) => {
    setSelectedVillage(village);
    setVillageFarmers([]);
    setFarmersError('');
    setFarmersLoading(true);
    try {
      const list = await villagesApi.getFarmers(getVillageId(village));
      setVillageFarmers(list);
    } catch (err) {
      setFarmersError(err?.message || 'Failed to load farmers for this village.');
    } finally {
      setFarmersLoading(false);
    }
  };

  const validateForm = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Village name is required.';
    if (!form.district.trim()) errors.district = 'District is required.';
    if (form.distance_km !== '' && Number(form.distance_km) < 0) {
      errors.distance_km = 'Distance cannot be negative.';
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
      taluka: form.taluka.trim() || undefined,
      district: form.district.trim(),
      pincode: form.pincode.trim() || undefined,
      distance_km: form.distance_km === '' ? undefined : Number(form.distance_km),
      status: form.status,
    };

    try {
      if (editingVillage) {
        await villagesApi.update(getVillageId(editingVillage), payload);
        setSuccess('Village updated successfully.');
      } else {
        await villagesApi.create(payload);
        setSuccess('Village added successfully.');
      }
      setFormOpen(false);
      await loadVillages();
    } catch (err) {
      setFormError(err?.message || 'Failed to save village.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    { key: 'name', label: 'Village Name' },
    { key: 'taluka', label: 'Taluka / Block' },
    { key: 'district', label: 'District' },
    {
      key: 'distance_km',
      label: 'Distance (km)',
      render: (row) => row.distance_km ?? row.distanceKm ?? '—',
    },
    {
      key: 'farmer_count',
      label: 'Farmers',
      render: (row) => row.farmer_count ?? row.farmerCount ?? '—',
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status || 'Active'} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (row) => (
        <div className="row-actions">
          <button
            type="button"
            className="icon-btn"
            title="View farmers in village"
            aria-label={`View farmers in ${row.name}`}
            onClick={() => openVillageFarmers(row)}
          >
            <Users size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title="Edit village"
            aria-label={`Edit ${row.name}`}
            onClick={() => openEditModal(row)}
          >
            <Pencil size={15} />
          </button>
        </div>
      ),
    },
  ];

  const farmerColumns = [
    { key: 'name', label: 'Farmer Name' },
    { key: 'phone', label: 'Phone' },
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
  ];

  return (
    <div className="page">
      <PageHeader
        title="Villages"
        description="Maintain service villages, districts, travel distances, and registered farmers."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadVillages} disabled={loading}>
              Refresh
            </Button>
            <Button variant="primary" icon={Plus} onClick={openAddModal}>
              Add Village
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadVillages} />}

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchVillage"
              placeholder="Search village, taluka, or district..."
              className="filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={filteredVillages}
          loading={loading}
          emptyIcon={MapPin}
          emptyTitle="No villages found"
          emptyDescription={
            search
              ? 'No villages match your search query.'
              : 'Click "Add Village" to create your first service village.'
          }
        />
      </section>

      <Modal
        isOpen={formOpen}
        title={editingVillage ? 'Edit Village' : 'Add Village'}
        subtitle="Fields marked with * are required."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="village-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingVillage ? 'Update Village' : 'Save Village'}
            </Button>
          </>
        }
      >
        <form id="village-form" onSubmit={handleSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Village Name"
              name="name"
              value={form.name}
              onChange={handleFieldChange}
              error={fieldErrors.name}
              placeholder="Enter village name"
              required
              disabled={submitting}
            />
            <InputField
              label="District"
              name="district"
              value={form.district}
              onChange={handleFieldChange}
              error={fieldErrors.district}
              placeholder="Enter district"
              required
              disabled={submitting}
            />
            <InputField
              label="Taluka / Block"
              name="taluka"
              value={form.taluka}
              onChange={handleFieldChange}
              placeholder="Optional taluka"
              disabled={submitting}
            />
            <InputField
              label="Pincode"
              name="pincode"
              value={form.pincode}
              onChange={handleFieldChange}
              placeholder="e.g. 380001"
              disabled={submitting}
            />
            <InputField
              label="Distance from Base (km)"
              name="distance_km"
              type="number"
              min="0"
              step="0.1"
              value={form.distance_km}
              onChange={handleFieldChange}
              error={fieldErrors.distance_km}
              placeholder="0"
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
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(selectedVillage)}
        title={selectedVillage ? `Farmers in ${selectedVillage.name}` : 'Village Farmers'}
        subtitle={
          selectedVillage?.district
            ? `${selectedVillage.taluka ? `${selectedVillage.taluka}, ` : ''}${selectedVillage.district}`
            : undefined
        }
        size="lg"
        onClose={() => setSelectedVillage(null)}
        footer={
          <Button variant="outline" onClick={() => setSelectedVillage(null)}>
            Close
          </Button>
        }
      >
        <DataTable
          columns={farmerColumns}
          rows={villageFarmers}
          loading={farmersLoading}
          error={farmersError || null}
          onRetry={selectedVillage ? () => openVillageFarmers(selectedVillage) : undefined}
          emptyIcon={Users}
          emptyTitle="No farmers in this village"
          emptyDescription="Farmers assigned to this village will appear here."
        />
      </Modal>
    </div>
  );
}
