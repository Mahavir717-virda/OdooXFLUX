import { useCallback, useEffect, useMemo, useState } from 'react';
import { Package, PackagePlus, Pencil, Plus, RefreshCw } from 'lucide-react';
import DataTable from './DataTable';
import Button from './Button';
import InputField from './InputField';
import Modal from './Modal';
import StatusBadge from './StatusBadge';
import ActionMenu from './ActionMenu';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { sparePartsApi } from '../services/api';

function getId(item) {
  return item?.id ?? item?._id;
}

const EMPTY_PART = {
  name: '',
  part_code: '',
  category: '',
  quantity: '0',
  min_stock: '5',
  unit: 'pcs',
  unit_price: '',
};

export default function SparePartsPanel() {
  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);

  const [editingPart, setEditingPart] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PART);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [updatingPart, setUpdatingPart] = useState(null);
  const [newQty, setNewQty] = useState('');
  const [qtyError, setQtyError] = useState('');
  const [updatingQty, setUpdatingQty] = useState(false);

  const loadParts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await sparePartsApi.list();
      setParts(list);
    } catch (err) {
      setError(err?.message || 'Failed to load spare parts.');
      setParts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    sparePartsApi
      .list()
      .then((list) => {
        if (active) setParts(list);
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || 'Failed to load spare parts.');
        setParts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isLowStock = (part) => {
    const qty = Number(part.quantity ?? part.stock ?? 0);
    const min = Number(part.min_stock ?? part.reorder_level ?? 0);
    return qty <= min;
  };

  const displayedParts = useMemo(
    () => (onlyLowStock ? parts.filter(isLowStock) : parts),
    [parts, onlyLowStock]
  );

  const lowStockCount = useMemo(() => parts.filter(isLowStock).length, [parts]);

  const openEditPart = (part) => {
    setEditingPart(part);
    setForm({
      name: part.name || '',
      part_code: part.part_code || '',
      category: part.category || '',
      quantity: String(part.quantity ?? 0),
      min_stock: String(part.min_stock ?? 0),
      unit: part.unit || 'pcs',
      unit_price: part.unit_price ?? part.price ?? '',
    });
    setFieldErrors({});
    setFormError('');
    setAddOpen(true);
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const errors = {};
    if (!form.name.trim()) errors.name = 'Part name is required.';
    if (!form.part_code.trim()) errors.part_code = 'Part code is required.';
    if (!form.category.trim()) errors.category = 'Category is required.';
    if (!form.unit.trim()) errors.unit = 'Unit is required.';
    if (form.quantity === '' || Number(form.quantity) < 0) {
      errors.quantity = 'Enter valid quantity (0 or more).';
    }
    if (form.min_stock === '' || Number(form.min_stock) < 0) {
      errors.min_stock = 'Enter valid low-stock threshold (0 or more).';
    }
    if (form.unit_price === '' || Number(form.unit_price) < 0) {
      errors.unit_price = 'Enter valid price (0 or more).';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setFormError('');
    setSuccess('');
    try {
      const payload = {
        name: form.name.trim(),
        part_code: form.part_code.trim() || undefined,
        category: form.category.trim() || undefined,
        quantity: Number(form.quantity),
        min_stock: Number(form.min_stock),
        unit: form.unit.trim() || 'pcs',
        unit_price: form.unit_price === '' ? undefined : Number(form.unit_price),
      };
      if (editingPart) {
        await sparePartsApi.update(getId(editingPart), payload);
        setSuccess(`Spare part "${payload.name}" updated.`);
      } else {
        await sparePartsApi.create(payload);
        setSuccess('Spare part added.');
      }
      setAddOpen(false);
      setEditingPart(null);
      setForm(EMPTY_PART);
      await loadParts();
    } catch (err) {
      setFormError(err?.message || 'Failed to save spare part.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateQty = async (e) => {
    e.preventDefault();
    if (newQty === '' || Number(newQty) < 0) {
      setQtyError('Enter a valid non-negative quantity.');
      return;
    }
    setUpdatingQty(true);
    setQtyError('');
    setSuccess('');
    try {
      await sparePartsApi.updateQuantity(getId(updatingPart), {
        quantity: Number(newQty),
      });
      setSuccess(`Updated stock for ${updatingPart.name}.`);
      setUpdatingPart(null);
      await loadParts();
    } catch (err) {
      setQtyError(err?.message || 'Failed to update stock quantity.');
    } finally {
      setUpdatingQty(false);
    }
  };

  const columns = [
    { key: 'part_code', label: 'Code', render: (row) => row.part_code || '—' },
    { key: 'name', label: 'Part Name' },
    { key: 'category', label: 'Category', render: (row) => row.category || '—' },
    {
      key: 'quantity',
      label: 'Available Stock',
      render: (row) => `${row.quantity ?? row.stock ?? 0} ${row.unit || 'pcs'}`,
    },
    {
      key: 'min_stock',
      label: 'Low-Stock Threshold',
      render: (row) => row.min_stock ?? row.reorder_level ?? 0,
    },
    {
      key: 'stock_status',
      label: 'Stock Status',
      render: (row) =>
        isLowStock(row) ? (
          <StatusBadge status="Low Stock" variant="danger" />
        ) : (
          <StatusBadge status="In Stock" variant="success" />
        ),
    },
    {
      key: 'actions',
      label: 'Action',
      render: (row) => (
        <ActionMenu
          label="Spare part actions"
          items={[
            {
              label: 'Edit',
              icon: Pencil,
              onClick: () => openEditPart(row),
            },
            {
              label: 'Update Qty',
              icon: PackagePlus,
              onClick: () => {
                setUpdatingPart(row);
                setNewQty(String(row.quantity ?? row.stock ?? 0));
                setQtyError('');
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">Spare Parts Inventory</h3>
          <p className="card-subtitle">
            {lowStockCount} low-stock item(s) requiring attention
          </p>
        </div>
        <div className="filter-bar">
          <Button
            variant={onlyLowStock ? 'danger' : 'outline'}
            size="sm"
            onClick={() => setOnlyLowStock((prev) => !prev)}
          >
            {onlyLowStock ? 'Showing Low Stock' : `Low Stock (${lowStockCount})`}
          </Button>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadParts} disabled={loading}>
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={Plus}
            onClick={() => {
              setEditingPart(null);
              setForm(EMPTY_PART);
              setFieldErrors({});
              setFormError('');
              setAddOpen(true);
            }}
          >
            Add Spare Part
          </Button>
        </div>
      </div>

      {success && (
        <div style={{ padding: '12px 20px 0' }}>
          <SuccessBanner message={success} onClose={() => setSuccess('')} />
        </div>
      )}
      {error && !loading && (
        <div style={{ padding: '12px 20px 0' }}>
          <ErrorBanner message={error} onRetry={loadParts} />
        </div>
      )}

      <DataTable
        columns={columns}
        rows={displayedParts}
        loading={loading}
        emptyIcon={Package}
        emptyTitle="No spare parts found"
        emptyDescription={
          onlyLowStock
            ? 'No spare parts are currently below threshold.'
            : 'Add spare parts to monitor stock levels.'
        }
      />

      <Modal
        isOpen={addOpen}
        title={editingPart ? 'Edit Spare Part' : 'Add Spare Part'}
        subtitle="Fields marked with * are required."
        onClose={() => {
          if (!submitting) {
            setAddOpen(false);
            setEditingPart(null);
          }
        }}
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setAddOpen(false);
                setEditingPart(null);
              }}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" form="spare-part-form" variant="primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingPart ? 'Update Part' : 'Save Part'}
            </Button>
          </>
        }
      >
        <form id="spare-part-form" onSubmit={handleAddSubmit} noValidate>
          {formError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={formError} onClose={() => setFormError('')} />
            </div>
          )}
          <div className="form-grid">
            <InputField
              label="Part Name"
              name="name"
              value={form.name}
              onChange={(e) => {
                setForm((p) => ({ ...p, name: e.target.value }));
                setFieldErrors((p) => ({ ...p, name: '' }));
              }}
              error={fieldErrors.name}
              required
              disabled={submitting}
            />
            <InputField
              label="Part Code"
              name="part_code"
              value={form.part_code}
              onChange={(e) => {
                setForm((p) => ({ ...p, part_code: e.target.value }));
                setFieldErrors((p) => ({ ...p, part_code: '' }));
              }}
              error={fieldErrors.part_code}
              required
              disabled={submitting}
            />
            <InputField
              label="Category"
              name="category"
              value={form.category}
              onChange={(e) => {
                setForm((p) => ({ ...p, category: e.target.value }));
                setFieldErrors((p) => ({ ...p, category: '' }));
              }}
              error={fieldErrors.category}
              placeholder="e.g. Filter, Belt, Oil"
              required
              disabled={submitting}
            />
            <InputField
              label="Unit"
              name="unit"
              value={form.unit}
              onChange={(e) => {
                setForm((p) => ({ ...p, unit: e.target.value }));
                setFieldErrors((p) => ({ ...p, unit: '' }));
              }}
              error={fieldErrors.unit}
              placeholder="pcs / L / kg"
              required
              disabled={submitting}
            />
            <InputField
              label="Opening Quantity"
              name="quantity"
              type="number"
              min="0"
              value={form.quantity}
              onChange={(e) => setForm((p) => ({ ...p, quantity: e.target.value }))}
              error={fieldErrors.quantity}
              required
              disabled={submitting}
            />
            <InputField
              label="Low-Stock Threshold"
              name="min_stock"
              type="number"
              min="0"
              value={form.min_stock}
              onChange={(e) => setForm((p) => ({ ...p, min_stock: e.target.value }))}
              error={fieldErrors.min_stock}
              required
              disabled={submitting}
            />
            <InputField
              label="Unit Price (₹)"
              name="unit_price"
              type="number"
              min="0"
              step="0.01"
              value={form.unit_price}
              onChange={(e) => setForm((p) => ({ ...p, unit_price: e.target.value }))}
              error={fieldErrors.unit_price}
              required
              disabled={submitting}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(updatingPart)}
        title="Update Stock Quantity"
        subtitle={updatingPart?.name}
        onClose={() => !updatingQty && setUpdatingPart(null)}
        footer={
          <>
            <Button variant="outline" onClick={() => setUpdatingPart(null)} disabled={updatingQty}>
              Cancel
            </Button>
            <Button type="submit" form="update-qty-form" variant="primary" disabled={updatingQty}>
              {updatingQty ? 'Updating...' : 'Save Quantity'}
            </Button>
          </>
        }
      >
        <form id="update-qty-form" onSubmit={handleUpdateQty} noValidate>
          {qtyError && (
            <div style={{ marginBottom: 14 }}>
              <ErrorBanner message={qtyError} onClose={() => setQtyError('')} />
            </div>
          )}
          <InputField
            label={`New Quantity (${updatingPart?.unit || 'pcs'})`}
            name="newQty"
            type="number"
            min="0"
            value={newQty}
            onChange={(e) => {
              setNewQty(e.target.value);
              setQtyError('');
            }}
            required
            disabled={updatingQty}
          />
        </form>
      </Modal>
    </section>
  );
}
