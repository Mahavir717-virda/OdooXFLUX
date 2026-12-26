import { useEffect, useState } from 'react';
import Modal from './Modal';
import Button from './Button';
import InputField from './InputField';
import { ErrorBanner } from './StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { fieldsApi } from '../services/api';
import {
  CROP_OPTIONS,
  EQUIPMENT_TYPES,
  REQUEST_SOURCES,
} from '../config/bookingOptions';

function getId(item) {
  return item?.id ?? item?._id ?? '';
}

function buildInitialForm(editingBooking, currentFarmer) {
  if (editingBooking) {
    return {
      farmer_id: String(editingBooking.farmer_id ?? editingBooking.farmer?.id ?? ''),
      village_id: String(editingBooking.village_id ?? editingBooking.village?.id ?? ''),
      field_id: String(editingBooking.field_id ?? editingBooking.field?.id ?? ''),
      area_acres: editingBooking.area_acres ?? editingBooking.area ?? '',
      equipment_type: String(
        editingBooking.equipment_type || editingBooking.equipmentType || 'tractor'
      ).toLowerCase(),
      crop: String(editingBooking.crop || 'soybean').toLowerCase(),
      requested_date: editingBooking.requested_date
        ? String(editingBooking.requested_date).slice(0, 10)
        : '',
      request_source: String(
        editingBooking.request_source || editingBooking.source || 'phone'
      ).toLowerCase(),
      notes: editingBooking.notes || '',
      voice_note_url:
        editingBooking.voice_note_url || editingBooking.voiceNoteUrl || '',
    };
  }
  return {
    farmer_id: currentFarmer ? String(getId(currentFarmer)) : '',
    village_id: currentFarmer?.village_id ? String(currentFarmer.village_id) : '',
    field_id: '',
    area_acres:
      currentFarmer?.land_area !== undefined && currentFarmer?.land_area !== null
        ? String(currentFarmer.land_area)
        : '',
    equipment_type: 'tractor',
    crop: 'soybean',
    requested_date: '',
    request_source: 'phone',
    notes: '',
    voice_note_url: '',
  };
}

function BookingFormContent({
  editingBooking,
  farmers,
  villages,
  isFarmer,
  submitting,
  apiError,
  onClearError,
  onSubmit,
}) {
  const currentFarmer = isFarmer && farmers.length > 0 ? farmers[0] : null;
  const [form, setForm] = useState(() => buildInitialForm(editingBooking, currentFarmer));
  const [fieldErrors, setFieldErrors] = useState({});
  const [savedFields, setSavedFields] = useState([]);
  const [fieldsLoading, setFieldsLoading] = useState(false);
  const [areaHelper, setAreaHelper] = useState('');
  const [bighaValue, setBighaValue] = useState('');
  const [bighaFactor, setBighaFactor] = useState('0.625');
  const [newFieldName, setNewFieldName] = useState('');
  const [savingField, setSavingField] = useState(false);

  const handleConvertBigha = () => {
    const b = Number(bighaValue);
    const f = Number(bighaFactor || 0.625);
    if (b > 0 && f > 0) {
      const acres = (b * f).toFixed(2);
      setForm((prev) => ({ ...prev, area_acres: acres }));
      setAreaHelper(`Converted ${b} bigha × ${f} = ${acres} acres.`);
      if (fieldErrors.area_acres) setFieldErrors((prev) => ({ ...prev, area_acres: '' }));
    }
  };

  const handleSaveField = async () => {
    if (!form.farmer_id || !newFieldName.trim() || !(Number(form.area_acres) > 0)) return;
    setSavingField(true);
    try {
      const saved = await fieldsApi.create({
        farmer_id: form.farmer_id,
        village_id: form.village_id || undefined,
        name: newFieldName.trim(),
        area_acres: Number(form.area_acres),
        area_bigha: bighaValue ? Number(bighaValue) : undefined,
        bigha_to_acres_factor: Number(bighaFactor || 0.625),
      });
      setSavedFields((prev) => [saved, ...prev]);
      setForm((prev) => ({ ...prev, field_id: String(saved.id) }));
      setNewFieldName('');
      setAreaHelper('Field saved in acres for future bookings.');
    } catch {
      setAreaHelper('Could not save field.');
    } finally {
      setSavingField(false);
    }
  };

  // Fetch saved fields when a farmer is selected so returning farmers do not re-enter area
  useEffect(() => {
    if (!form.farmer_id) return;

    let active = true;
    fieldsApi
      .listByFarmer(form.farmer_id)
      .then((list) => {
        if (active) setSavedFields(list);
      })
      .catch(() => {
        if (active) setSavedFields([]);
      })
      .finally(() => {
        if (active) setFieldsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [form.farmer_id]);

  const handleFarmerChange = (e) => {
    const selectedId = e.target.value;
    const farmer = farmers.find((f) => String(getId(f)) === selectedId);
    const savedVillageId = farmer
      ? String(farmer.village_id ?? farmer.village?.id ?? '')
      : '';
    const savedLandArea = farmer?.land_area ?? farmer?.landArea;

    setSavedFields([]);
    setFieldsLoading(Boolean(selectedId));

    setForm((prev) => ({
      ...prev,
      farmer_id: selectedId,
      village_id: savedVillageId || prev.village_id,
      field_id: '',
      area_acres:
        !editingBooking && savedLandArea !== undefined && savedLandArea !== null && savedLandArea !== ''
          ? String(savedLandArea)
          : prev.area_acres,
    }));

    setAreaHelper(
      !editingBooking && savedLandArea !== undefined && savedLandArea !== null && savedLandArea !== ''
        ? 'Pre-filled from farmer’s saved profile. Select a specific field or update if needed.'
        : ''
    );
    if (fieldErrors.farmer_id) setFieldErrors((prev) => ({ ...prev, farmer_id: '' }));
    if (apiError) onClearError?.();
  };

  const handleSavedFieldChange = (e) => {
    const fieldId = e.target.value;
    const matched = savedFields.find((f) => String(getId(f)) === fieldId);
    const fieldArea = matched?.area_acres ?? matched?.area ?? matched?.acres;

    setForm((prev) => ({
      ...prev,
      field_id: fieldId,
      area_acres:
        fieldArea !== undefined && fieldArea !== null ? String(fieldArea) : prev.area_acres,
      village_id:
        matched?.village_id ? String(matched.village_id) : prev.village_id,
    }));

    setAreaHelper(
      matched && fieldArea !== undefined
        ? 'Area auto-filled from selected saved field.'
        : ''
    );
    if (fieldErrors.area_acres) setFieldErrors((prev) => ({ ...prev, area_acres: '' }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    if (apiError) onClearError?.();
  };

  const validate = () => {
    const errors = {};
    if (!form.farmer_id) errors.farmer_id = 'Please select a farmer.';
    if (!form.village_id) errors.village_id = 'Please select a village.';
    if (!form.equipment_type) errors.equipment_type = 'Please select equipment type.';
    if (!form.crop) errors.crop = 'Please select a crop.';
    if (!form.requested_date) errors.requested_date = 'Please choose a requested date.';
    if (!form.request_source) errors.request_source = 'Please select request source.';
    if (form.area_acres === '' || Number(form.area_acres) <= 0) {
      errors.area_acres = 'Enter a valid area greater than 0 acres.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    onSubmit({
      farmer_id: form.farmer_id,
      village_id: form.village_id,
      field_id: form.field_id || undefined,
      area_acres: Number(form.area_acres),
      equipment_type: form.equipment_type,
      crop: form.crop,
      requested_date: form.requested_date,
      request_source: form.request_source,
      notes: form.notes.trim() || undefined,
      voice_note_url: form.voice_note_url.trim() || undefined,
    });
  };

  const farmerOptions = farmers.map((f) => ({
    value: String(getId(f)),
    label: f.phone ? `${f.name} (${f.phone})` : f.name,
  }));

  const villageOptions = villages.map((v) => ({
    value: String(getId(v)),
    label: v.district ? `${v.name} (${v.district})` : v.name,
  }));

  const fieldOptions = savedFields.map((fld) => {
    const acres = fld.area_acres ?? fld.area ?? fld.acres;
    const label = fld.name || fld.label || `Field ${getId(fld)}`;
    return {
      value: String(getId(fld)),
      label: acres !== undefined ? `${label} — ${acres} acres` : label,
    };
  });

  return (
    <form id="booking-form" onSubmit={handleSubmit} noValidate>
      {apiError && (
        <div style={{ marginBottom: 14 }}>
          <ErrorBanner message={apiError} onClose={onClearError} />
        </div>
      )}
      <div className="form-grid">
        <InputField
          label="Farmer"
          name="farmer_id"
          as="select"
          placeholder={isFarmer ? undefined : 'Select farmer'}
          options={farmerOptions}
          value={form.farmer_id}
          onChange={handleFarmerChange}
          error={fieldErrors.farmer_id}
          required
          disabled={submitting || isFarmer}
        />
        <InputField
          label="Village"
          name="village_id"
          as="select"
          placeholder="Select village"
          options={villageOptions}
          value={form.village_id}
          onChange={handleChange}
          error={fieldErrors.village_id}
          required
          disabled={submitting}
        />

        {savedFields.length > 0 && (
          <InputField
            label="Saved Field"
            name="field_id"
            as="select"
            placeholder={fieldsLoading ? 'Loading fields...' : 'Choose a saved field (optional)'}
            options={fieldOptions}
            value={form.field_id}
            onChange={handleSavedFieldChange}
            helperText="Selecting a saved field auto-fills the area below."
            disabled={submitting || fieldsLoading}
          />
        )}

        <InputField
          label="Area (Acres)"
          name="area_acres"
          type="number"
          min="0.1"
          step="0.1"
          value={form.area_acres}
          onChange={handleChange}
          error={fieldErrors.area_acres}
          helperText={areaHelper || (fieldsLoading ? 'Checking saved fields...' : undefined)}
          placeholder="e.g. 5.5"
          required
          disabled={submitting}
        />

        <div
          style={{
            gridColumn: '1 / -1',
            padding: 12,
            borderRadius: 8,
            border: '1px solid var(--color-border)',
            background: 'var(--color-surface-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div style={{ flex: '1 1 120px' }}>
              <InputField
                label="Bigha"
                name="bigha_input"
                type="number"
                min="0"
                step="0.1"
                value={bighaValue}
                onChange={(e) => setBighaValue(e.target.value)}
                placeholder="e.g. 12"
                disabled={submitting}
              />
            </div>
            <div style={{ flex: '1 1 120px' }}>
              <InputField
                label="Bigha → Acre factor"
                name="bigha_factor"
                type="number"
                min="0.01"
                step="0.005"
                value={bighaFactor}
                onChange={(e) => setBighaFactor(e.target.value)}
                disabled={submitting}
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={handleConvertBigha}
              disabled={submitting || !bighaValue}
            >
              Convert to Acres
            </Button>
          </div>

          {form.farmer_id && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <div style={{ flex: '1 1 200px' }}>
                <InputField
                  label="Save current area as field (optional)"
                  name="save_field_name"
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  placeholder="e.g. North Plot"
                  disabled={submitting || savingField}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                onClick={handleSaveField}
                disabled={submitting || savingField || !newFieldName.trim() || !(Number(form.area_acres) > 0)}
              >
                {savingField ? 'Saving...' : 'Save Field'}
              </Button>
            </div>
          )}
        </div>

        <InputField
          label="Equipment Type"
          name="equipment_type"
          as="select"
          options={EQUIPMENT_TYPES}
          value={form.equipment_type}
          onChange={handleChange}
          error={fieldErrors.equipment_type}
          required
          disabled={submitting}
        />
        <InputField
          label="Crop"
          name="crop"
          as="select"
          options={CROP_OPTIONS}
          value={form.crop}
          onChange={handleChange}
          error={fieldErrors.crop}
          required
          disabled={submitting}
        />
        <InputField
          label="Requested Date"
          name="requested_date"
          type="date"
          value={form.requested_date}
          onChange={handleChange}
          error={fieldErrors.requested_date}
          required
          disabled={submitting}
        />
        <InputField
          label="Request Source"
          name="request_source"
          as="select"
          options={REQUEST_SOURCES}
          value={form.request_source}
          onChange={handleChange}
          error={fieldErrors.request_source}
          required
          disabled={submitting}
        />
        <InputField
          label="Voice Note URL (Optional)"
          name="voice_note_url"
          type="url"
          placeholder="https://... (optional voice-note link)"
          value={form.voice_note_url}
          onChange={handleChange}
          fullWidth
          disabled={submitting}
        />
        <InputField
          label="Notes (Optional)"
          name="notes"
          as="textarea"
          placeholder="Field directions, timing preference, or special instructions"
          value={form.notes}
          onChange={handleChange}
          fullWidth
          disabled={submitting}
        />
      </div>
    </form>
  );
}

export default function BookingFormModal({
  isOpen,
  editingBooking,
  farmers = [],
  villages = [],
  submitting = false,
  apiError = '',
  onClearError,
  onClose,
  onSubmit,
}) {
  const { role } = useAuth();
  const isFarmer = role === ROLES.FARMER;
  return (
    <Modal
      isOpen={isOpen}
      title={editingBooking ? 'Edit Booking' : 'Create Booking'}
      subtitle="Returning farmers automatically pre-fill their village and saved field area."
      size="lg"
      onClose={() => !submitting && onClose()}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" form="booking-form" variant="primary" disabled={submitting}>
            {submitting ? 'Saving...' : editingBooking ? 'Update Booking' : 'Create Booking'}
          </Button>
        </>
      }
    >
      {isOpen && (
        <BookingFormContent
          key={`${editingBooking ? getId(editingBooking) : 'new'}-${isFarmer && farmers[0] ? getId(farmers[0]) : ''}`}
          editingBooking={editingBooking}
          farmers={farmers}
          villages={villages}
          isFarmer={isFarmer}
          submitting={submitting}
          apiError={apiError}
          onClearError={onClearError}
          onSubmit={onSubmit}
        />
      )}
    </Modal>
  );
}
