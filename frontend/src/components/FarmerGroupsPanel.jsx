import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2, Users } from 'lucide-react';
import Button from './Button';
import DataTable from './DataTable';
import InputField from './InputField';
import Modal from './Modal';
import { ErrorBanner, SuccessBanner } from './StateMessage';
import { EQUIPMENT_TYPES, formatLabel } from '../config/bookingOptions';
import { groupsApi } from '../services/api';

export default function FarmerGroupsPanel({ farmers = [], villages = [] }) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [groupForm, setGroupForm] = useState({ name: '', village_id: '' });
  const [saving, setSaving] = useState(false);

  const [managingGroup, setManagingGroup] = useState(null);
  const [memberFarmerId, setMemberFarmerId] = useState('');
  const [rateForm, setRateForm] = useState({ equipment_type: 'seed_drill', special_rate: '' });
  const [modalError, setModalError] = useState('');

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await groupsApi.list();
      setGroups(list);
      setManagingGroup((prev) =>
        prev ? list.find((g) => g.id === prev.id) || null : null
      );
    } catch (err) {
      setError(err?.message || 'Failed to load farmer groups.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    groupsApi
      .list()
      .then((list) => {
        if (active) setGroups(list);
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load farmer groups.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!groupForm.name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await groupsApi.create(groupForm);
      setSuccess('Farmer group created.');
      setCreateOpen(false);
      setGroupForm({ name: '', village_id: '' });
      await loadGroups();
    } catch (err) {
      setError(err?.message || 'Failed to create group.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteGroup = async (id) => {
    try {
      await groupsApi.remove(id);
      setSuccess('Farmer group deleted.');
      await loadGroups();
    } catch (err) {
      setError(err?.message || 'Failed to delete group.');
    }
  };

  const handleAddMember = async () => {
    if (!managingGroup || !memberFarmerId) return;
    setModalError('');
    try {
      await groupsApi.addMember(managingGroup.id, memberFarmerId);
      setMemberFarmerId('');
      await loadGroups();
    } catch (err) {
      setModalError(err?.message || 'Failed to add member.');
    }
  };

  const handleRemoveMember = async (farmerId) => {
    if (!managingGroup) return;
    setModalError('');
    try {
      await groupsApi.removeMember(managingGroup.id, farmerId);
      await loadGroups();
    } catch (err) {
      setModalError(err?.message || 'Failed to remove member.');
    }
  };

  const handleSaveRate = async (e) => {
    e.preventDefault();
    if (!managingGroup || rateForm.special_rate === '') return;
    setModalError('');
    try {
      await groupsApi.upsertRate(managingGroup.id, rateForm);
      setRateForm({ equipment_type: 'seed_drill', special_rate: '' });
      await loadGroups();
    } catch (err) {
      setModalError(err?.message || 'Failed to save group rate.');
    }
  };

  const handleRemoveRate = async (overrideId) => {
    if (!managingGroup) return;
    try {
      await groupsApi.removeRate(managingGroup.id, overrideId);
      await loadGroups();
    } catch (err) {
      setModalError(err?.message || 'Failed to remove rate.');
    }
  };

  const columns = [
    { key: 'name', label: 'Group Name' },
    { key: 'village_name', label: 'Village', render: (r) => r.village_name || '—' },
    { key: 'member_count', label: 'Members', render: (r) => r.member_count ?? 0 },
    {
      key: 'rates',
      label: 'Agreed Rates',
      render: (r) =>
        r.rate_overrides?.length
          ? r.rate_overrides
              .map((o) => `${formatLabel(o.equipment_type)}: ₹${o.special_rate}`)
              .join(', ')
          : 'Standard rates',
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="row-actions">
          <Button variant="secondary" size="sm" onClick={() => { setModalError(''); setManagingGroup(r); }}>
            Manage
          </Button>
          <button
            type="button"
            className="icon-btn"
            title="Delete group"
            aria-label={`Delete ${r.name}`}
            onClick={() => handleDeleteGroup(r.id)}
          >
            <Trash2 size={15} />
          </button>
        </div>
      ),
    },
  ];

  const villageOptions = villages.map((v) => ({ value: String(v.id), label: v.name }));
  const farmerOptions = farmers.map((f) => ({
    value: String(f.id),
    label: f.phone ? `${f.name} (${f.phone})` : f.name,
  }));

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">Farmer Groups & Agreed Rates</h3>
          <p className="card-subtitle">
            Group rates automatically apply during booking display and invoice billing.
          </p>
        </div>
        <div className="filter-bar">
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadGroups} disabled={loading}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" icon={Plus} onClick={() => setCreateOpen(true)}>
            Add Group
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
          <ErrorBanner message={error} onRetry={loadGroups} />
        </div>
      )}

      <DataTable
        columns={columns}
        rows={groups}
        loading={loading}
        emptyIcon={Users}
        emptyTitle="No farmer groups yet"
        emptyDescription="Create a group to assign members and set agreed special rental rates."
      />

      <Modal
        isOpen={createOpen}
        title="Add Farmer Group"
        onClose={() => !saving && setCreateOpen(false)}
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="group-create-form" variant="primary" disabled={saving}>
              {saving ? 'Creating...' : 'Create Group'}
            </Button>
          </>
        }
      >
        <form id="group-create-form" onSubmit={handleCreateGroup} noValidate>
          <div className="form-grid">
            <InputField
              label="Group Name"
              name="groupName"
              value={groupForm.name}
              onChange={(e) => setGroupForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Rampur Cooperative"
              required
            />
            <InputField
              label="Village (Optional)"
              name="groupVillage"
              as="select"
              placeholder="Select village"
              options={villageOptions}
              value={groupForm.village_id}
              onChange={(e) => setGroupForm((p) => ({ ...p, village_id: e.target.value }))}
            />
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(managingGroup)}
        title={managingGroup ? `Manage ${managingGroup.name}` : 'Manage Group'}
        size="lg"
        onClose={() => setManagingGroup(null)}
        footer={
          <Button variant="outline" onClick={() => setManagingGroup(null)}>
            Close
          </Button>
        }
      >
        {managingGroup && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {modalError && <ErrorBanner message={modalError} onClose={() => setModalError('')} />}

            <div>
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Members ({managingGroup.members?.length || 0})</h4>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <div style={{ flex: 1 }}>
                  <InputField
                    name="addMemberFarmer"
                    as="select"
                    placeholder="Select farmer to add"
                    options={farmerOptions}
                    value={memberFarmerId}
                    onChange={(e) => setMemberFarmerId(e.target.value)}
                  />
                </div>
                <Button variant="primary" size="sm" onClick={handleAddMember} disabled={!memberFarmerId}>
                  Add Member
                </Button>
              </div>
              {managingGroup.members?.length ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {managingGroup.members.map((m) => (
                    <span key={m.farmer_id} className="role-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {m.name}
                      <button
                        type="button"
                        style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'inherit', padding: 0 }}
                        onClick={() => handleRemoveMember(m.farmer_id)}
                        aria-label={`Remove ${m.name}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>No members added yet.</p>
              )}
            </div>

            <div>
              <h4 style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Agreed Rate Overrides</h4>
              <form onSubmit={handleSaveRate} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 10 }}>
                <div style={{ flex: '1 1 180px' }}>
                  <InputField
                    label="Equipment Type"
                    name="overrideType"
                    as="select"
                    options={EQUIPMENT_TYPES}
                    value={rateForm.equipment_type}
                    onChange={(e) => setRateForm((p) => ({ ...p, equipment_type: e.target.value }))}
                  />
                </div>
                <div style={{ flex: '1 1 140px' }}>
                  <InputField
                    label="Special Rate (₹)"
                    name="overrideRate"
                    type="number"
                    min="0"
                    step="1"
                    value={rateForm.special_rate}
                    onChange={(e) => setRateForm((p) => ({ ...p, special_rate: e.target.value }))}
                    required
                  />
                </div>
                <Button type="submit" variant="primary" size="sm">
                  Save Rate
                </Button>
              </form>
              {managingGroup.rate_overrides?.length ? (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Equipment Type</th>
                        <th>Special Rate</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {managingGroup.rate_overrides.map((o) => (
                        <tr key={o.id}>
                          <td>{formatLabel(o.equipment_type)}</td>
                          <td>₹{o.special_rate}</td>
                          <td>
                            <Button variant="outline" size="sm" onClick={() => handleRemoveRate(o.id)}>
                              Remove
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>No special rates set.</p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
