import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, RefreshCw, UserCog } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Button from '../components/Button';
import DataTable from '../components/DataTable';
import InputField from '../components/InputField';
import Modal from '../components/Modal';
import StatusBadge from '../components/StatusBadge';
import { ErrorBanner, SuccessBanner } from '../components/StateMessage';
import { operatorsApi } from '../services/api';

const AVAILABILITY_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'inactive', label: 'Inactive' },
];

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  password: '',
  license_number: '',
  skills: '',
  availability_status: 'available',
};

function getOperatorId(row) {
  return row?.id ?? row?._id;
}

export default function Operators() {
  const [operators, setOperators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingOperator, setEditingOperator] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadOperators = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await operatorsApi.list();
      setOperators(list);
    } catch (err) {
      setError(err?.message || 'Failed to load operators.');
      setOperators([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    operatorsApi
      .list()
      .then((list) => {
        if (active) setOperators(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load operators.');
        setOperators([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredOperators = useMemo(() => {
    const query = search.trim().toLowerCase();
    return operators.filter((op) => {
      const availability = op.availability_status || op.status || '';
      if (statusFilter && availability.toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!query) return true;
      return (
        String(op.name || '').toLowerCase().includes(query) ||
        String(op.phone || '').toLowerCase().includes(query) ||
        String(op.license_number || op.licenseNo || '').toLowerCase().includes(query)
      );
    });
  }, [operators, search, statusFilter]);

  const openAddModal = () => {
    setEditingOperator(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (op) => {
    setEditingOperator(op);
    setForm({
      name: op.name || '',
      phone: op.phone || '',
      email: op.email || '',
      license_number: op.license_number || op.licenseNo || '',
      skills: Array.isArray(op.skills) ? op.skills.join(', ') : op.skills || '',
      availability_status: String(
        op.availability_status || op.status || 'available'
      ).toLowerCase(),
    });
    setFieldErrors({});
    setFormError('');
    setFormOpen(true);
  };

  const validateForm = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = 'Operator name is required.';
    if (!form.phone.trim()) {
      errors.phone = 'Phone number is required.';
    } else if (form.phone.replace(/[^\d]/g, '').length < 10) {
      errors.phone = 'Enter a valid phone number (at least 10 digits).';
    }
    if (!editingOperator && (!form.password || form.password.length < 6)) {
      errors.password = 'Initial password must be at least 6 characters.';
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Enter a valid email address.';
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
      password: !editingOperator ? form.password : undefined,
      license_number: form.license_number.trim() || undefined,
      skills: form.skills.trim() || undefined,
      availability_status: form.availability_status,
      status: form.availability_status,
    };

    try {
      if (editingOperator) {
        await operatorsApi.update(getOperatorId(editingOperator), payload);
        setSuccess('Operator updated successfully.');
      } else {
        await operatorsApi.create(payload);
        setSuccess('Operator added successfully.');
      }
      setFormOpen(false);
      await loadOperators();
    } catch (err) {
      setFormError(err?.message || 'Failed to save operator.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns = [
    { key: 'name', label: 'Operator Name' },
    { key: 'phone', label: 'Phone' },
    {
      key: 'license_number',
      label: 'License No.',
      render: (row) => row.license_number || row.licenseNo || '—',
    },
    {
      key: 'skills',
      label: 'Equipment Skills',
      render: (row) =>
        Array.isArray(row.skills) ? row.skills.join(', ') : row.skills || '—',
    },
    {
      key: 'availability_status',
      label: 'Availability',
      render: (row) => (
        <StatusBadge status={row.availability_status || row.status || 'Available'} />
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
            title="Edit operator"
            aria-label={`Edit ${row.name}`}
            onClick={() => openEditModal(row)}
          >
            <Pencil size={15} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="page">
      <PageHeader
        title="Operators"
        description="Manage equipment operators, licenses, skills, and availability status."
        actions={
          <>
            <Button variant="outline" icon={RefreshCw} onClick={loadOperators} disabled={loading}>
              Refresh
            </Button>
            <Button variant="primary" icon={Plus} onClick={openAddModal}>
              Add Operator
            </Button>
          </>
        }
      />

      {success && <SuccessBanner message={success} onClose={() => setSuccess('')} />}
      {error && !loading && <ErrorBanner message={error} onRetry={loadOperators} />}

      <section className="card">
        <div className="card-header">
          <div className="filter-bar" style={{ width: '100%' }}>
            <InputField
              name="searchOperator"
              placeholder="Search name, phone, or license..."
              className="filter-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <InputField
              name="availabilityFilter"
              as="select"
              placeholder="All Availability"
              options={AVAILABILITY_OPTIONS}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={filteredOperators}
          loading={loading}
          emptyIcon={UserCog}
          emptyTitle="No operators found"
          emptyDescription={
            search || statusFilter
              ? 'No operators match your current filters.'
              : 'Click "Add Operator" to register your first operator.'
          }
        />
      </section>

      <Modal
        isOpen={formOpen}
        title={editingOperator ? 'Edit Operator' : 'Add Operator'}
        subtitle="Fields marked with * are required."
        onClose={() => !submitting && setFormOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="operator-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingOperator ? 'Update Operator' : 'Save Operator'}
            </Button>
          </>
        }
      >
        <form id="operator-form" onSubmit={handleSubmit} noValidate>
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
              placeholder="Enter operator name"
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
              disabled={submitting || Boolean(editingOperator)}
            />
            {!editingOperator && (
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
              label="License Number"
              name="license_number"
              value={form.license_number}
              onChange={handleFieldChange}
              placeholder="Driving / operator license"
              disabled={submitting}
            />
            <InputField
              label="Availability Status"
              name="availability_status"
              as="select"
              options={AVAILABILITY_OPTIONS}
              value={form.availability_status}
              onChange={handleFieldChange}
              disabled={submitting}
            />
            <InputField
              label="Equipment Skills"
              name="skills"
              value={form.skills}
              onChange={handleFieldChange}
              placeholder="e.g. Tractor, Harvester, Rotavator"
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
