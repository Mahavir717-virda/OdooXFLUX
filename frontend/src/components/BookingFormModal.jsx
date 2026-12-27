import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';
import { ErrorBanner } from './StateMessage';
import { useAuth } from '../context/AuthContext';
import { ROLES } from '../config/roles';
import { schedulingApi } from '../services/api';

import tractorImg from '../../../Images/Tractor + harvester.webp';
import seedDrillImg from '../../../Images/Seed Drill.jpg';
import harvesterImg from '../../../Images/Combined Harvester.webp';
import sprayerImg from '../../../Images/Battery Sprayers.jpg';
import pumpImg from '../../../Images/Water Pumps.webp';

const BIGHA_TO_ACRES = 0.625;

const RENTAL_OPTIONS = [
  {
    equipment_type: 'tractor',
    label: 'Tractor + Rotavator',
    rate: 1000,
    unit_label: 'Per hour',
    billing_unit: 'hour',
    image: tractorImg,
  },
  {
    equipment_type: 'seed_drill',
    label: 'Seed Drill',
    rate: 900,
    unit_label: 'Per acre',
    billing_unit: 'acre',
    image: seedDrillImg,
  },
  {
    equipment_type: 'combine_harvester',
    label: 'Combine Harvester',
    rate: 2000,
    unit_label: 'Per acre',
    billing_unit: 'acre',
    image: harvesterImg,
  },
  {
    equipment_type: 'sprayer',
    label: 'Battery Sprayers',
    rate: 300,
    unit_label: 'Per day',
    billing_unit: 'day',
    // Asset filenames in Images/ are swapped (Water Pumps.webp shows the backpack sprayer)
    image: pumpImg,
  },
  {
    equipment_type: 'water_pump',
    label: 'Water Pumps',
    rate: 300,
    unit_label: 'Per day',
    billing_unit: 'day',
    image: sprayerImg,
  },
];

const CROP_CARDS = [
  { value: 'wheat', label: 'Wheat', emoji: '🌾', subtitle: 'Rabi season crop' },
  { value: 'soybean', label: 'Soyabean', emoji: '🌱', subtitle: 'Kharif season crop' },
];

const STEPS = ['Select Rentals', 'Select Area', 'Select Crop', 'Request Date'];

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatRateRange(fallbackRate, stats) {
  const minR =
    stats && stats.min_rate !== null && stats.min_rate !== undefined
      ? Number(stats.min_rate)
      : null;
  const maxR =
    stats && stats.max_rate !== null && stats.max_rate !== undefined
      ? Number(stats.max_rate)
      : null;
  if (Number.isFinite(minR) && Number.isFinite(maxR)) {
    if (Math.abs(maxR - minR) < 0.005) {
      return `₹${minR.toLocaleString('en-IN')}`;
    }
    return `₹${minR.toLocaleString('en-IN')}–₹${maxR.toLocaleString('en-IN')}`;
  }
  return `₹${Number(fallbackRate || 0).toLocaleString('en-IN')}`;
}

function getBillingUnit(fallbackUnit, stats) {
  return stats?.rental_unit || fallbackUnit;
}

function getId(item) {
  return item?.id ?? item?._id ?? '';
}

function WizardContent({
  editingBooking,
  farmers,
  villages,
  isFarmer,
  submitting,
  apiError,
  onClearError,
  onSubmit,
  onClose,
}) {
  const currentFarmer = isFarmer && farmers.length > 0 ? farmers[0] : null;
  const todayIST = useMemo(() => getTodayIST(), []);

  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState('');

  const [farmerId, setFarmerId] = useState(() =>
    editingBooking
      ? String(editingBooking.farmer_id ?? editingBooking.farmer?.id ?? '')
      : currentFarmer
        ? String(getId(currentFarmer))
        : ''
  );
  const [villageId, setVillageId] = useState(() =>
    editingBooking
      ? String(editingBooking.village_id ?? editingBooking.village?.id ?? '')
      : currentFarmer?.village_id
        ? String(currentFarmer.village_id)
        : ''
  );
  const [selectedRentals, setSelectedRentals] = useState(() => {
    if (editingBooking?.rental_items?.length) {
      return editingBooking.rental_items.map((item) => item.equipment_type);
    }
    if (editingBooking?.equipment_type) {
      return [String(editingBooking.equipment_type).toLowerCase()];
    }
    return [];
  });
  const [areaUnit, setAreaUnit] = useState('acres');
  const [areaValue, setAreaValue] = useState(() =>
    editingBooking?.area_acres !== undefined && editingBooking?.area_acres !== null
      ? String(editingBooking.area_acres)
      : ''
  );
  const [crop, setCrop] = useState(() =>
    editingBooking?.crop ? String(editingBooking.crop).toLowerCase() : ''
  );
  const [requestedDate, setRequestedDate] = useState(() =>
    editingBooking?.requested_date
      ? String(editingBooking.requested_date).slice(0, 10)
      : todayIST
  );
  const [notes, setNotes] = useState(() => editingBooking?.notes || '');
  const [farmerSearch, setFarmerSearch] = useState('');
  const [availabilityMap, setAvailabilityMap] = useState({});
  const [availDateLoaded, setAvailDateLoaded] = useState('');
  const [availLoading, setAvailLoading] = useState(true);
  const [availError, setAvailError] = useState('');
  const availReqRef = useRef(0);

  const targetDate = requestedDate || todayIST;

  const visibleFarmers = useMemo(() => {
    const q = farmerSearch.trim().toLowerCase();
    const matched = q
      ? farmers.filter(
          (f) =>
            String(f.name || '').toLowerCase().includes(q) ||
            String(f.phone || '').toLowerCase().includes(q) ||
            String(f.village_name || '').toLowerCase().includes(q)
        )
      : farmers;
    const limited = matched.slice(0, 100);
    if (farmerId && !limited.some((f) => String(getId(f)) === farmerId)) {
      const selected = farmers.find((f) => String(getId(f)) === farmerId);
      if (selected) return [selected, ...limited];
    }
    return limited;
  }, [farmers, farmerSearch, farmerId]);

  // Load live equipment availability, rates & units (including tools) for the selected date
  const fetchAvailability = useCallback(
    async ({ silent = false } = {}) => {
      const reqId = ++availReqRef.current;
      if (!silent) setAvailLoading(true);
      try {
        const rows = await schedulingApi.getFleetSummary({
          date: targetDate,
          include_tools: true,
        });
        if (reqId !== availReqRef.current) return;
        const map = {};
        for (const r of Array.isArray(rows) ? rows : []) {
          if (r?.equipment_type) {
            map[String(r.equipment_type).toLowerCase()] = r;
          }
        }
        setAvailabilityMap(map);
        setAvailDateLoaded(targetDate);
        setAvailError('');
      } catch (err) {
        if (reqId !== availReqRef.current) return;
        console.error('[BookingFormModal] fleet-summary error:', err);
        setAvailError(err?.message || 'Could not load live availability counts.');
      } finally {
        if (reqId === availReqRef.current) setAvailLoading(false);
      }
    },
    [targetDate]
  );

  // Fetch immediately on open and whenever requested date changes
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAvailability();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchAvailability]);

  // Refresh automatically on window focus, tab visibility restore, and every 15s while open
  useEffect(() => {
    const handleFocus = () => {
      fetchAvailability({ silent: true });
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchAvailability({ silent: true });
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchAvailability({ silent: true });
      }
    }, 15000);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(interval);
    };
  }, [fetchAvailability]);

  const dateSyncPending = availLoading && availDateLoaded !== targetDate;

  const convertedAcres = useMemo(() => {
    const val = Number(areaValue);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return areaUnit === 'bighas'
      ? Number((val * BIGHA_TO_ACRES).toFixed(2))
      : Number(val.toFixed(2));
  }, [areaUnit, areaValue]);

  const originalTypes = useMemo(() => {
    if (editingBooking?.rental_items?.length) {
      return editingBooking.rental_items.map((item) =>
        String(item.equipment_type).toLowerCase()
      );
    }
    if (editingBooking?.equipment_type) {
      return [String(editingBooking.equipment_type).toLowerCase()];
    }
    return [];
  }, [editingBooking]);
  const originalDate = editingBooking?.requested_date
    ? String(editingBooking.requested_date).slice(0, 10)
    : '';

  const isUnavailableForType = (type) => {
    const stats = availabilityMap[type];
    return Boolean(stats) && Number(stats.available ?? 0) <= 0;
  };

  const getBlockedSelectedLabels = () => {
    if (!isFarmer) return [];
    const targetDate = requestedDate || todayIST;
    return selectedRentals
      .filter((t) => {
        const keptSameEditingItem =
          Boolean(editingBooking) &&
          originalTypes.includes(t) &&
          targetDate === originalDate;
        return !keptSameEditingItem && isUnavailableForType(t);
      })
      .map((t) => RENTAL_OPTIONS.find((opt) => opt.equipment_type === t)?.label || t);
  };

  const toggleRental = (type) => {
    const alreadySelected = selectedRentals.includes(type);
    const targetDate = requestedDate || todayIST;
    const keptSameEditingItem =
      Boolean(editingBooking) &&
      originalTypes.includes(type) &&
      targetDate === originalDate;

    if (isFarmer && !alreadySelected && !keptSameEditingItem && isUnavailableForType(type)) {
      const label = RENTAL_OPTIONS.find((opt) => opt.equipment_type === type)?.label || type;
      setStepError(`${label} is not available on ${targetDate}. Please choose another equipment or date.`);
      return;
    }

    setStepError('');
    if (onClearError) onClearError();
    setSelectedRentals((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]
    );
  };

  const validateStep = (s) => {
    if (s === 0) {
      if (!isFarmer && !farmerId) return 'Please select a farmer.';
      if (selectedRentals.length === 0) return 'Please select at least one rental option.';
      const blocked = getBlockedSelectedLabels();
      if (blocked.length > 0) {
        return `${blocked.join(', ')} ${blocked.length > 1 ? 'are' : 'is'} not available on ${requestedDate || todayIST}. Please deselect ${blocked.length > 1 ? 'them' : 'it'} to continue.`;
      }
    }
    if (s === 1) {
      const val = Number(areaValue);
      if (!areaValue || !Number.isFinite(val) || val <= 0) {
        return `Please enter a valid positive area in ${areaUnit}.`;
      }
      if (val > 5000) {
        return 'Entered area seems too large. Please double-check the value.';
      }
    }
    if (s === 2) {
      if (!crop) return 'Please select a crop (Wheat or Soyabean).';
    }
    if (s === 3) {
      if (!requestedDate) return 'Please select a requested date.';
      if (requestedDate < todayIST) {
        return `Past dates are not allowed. Choose ${todayIST} or later.`;
      }
      const blocked = getBlockedSelectedLabels();
      if (blocked.length > 0) {
        return `${blocked.join(', ')} ${blocked.length > 1 ? 'are' : 'is'} not available on ${requestedDate}. Please choose another date or change your rental selection.`;
      }
    }
    return '';
  };

  const handleNext = (e) => {
    e.preventDefault();
    const err = validateStep(step);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError('');
    setStep((prev) => Math.min(STEPS.length - 1, prev + 1));
  };

  const handleBack = () => {
    setStepError('');
    setStep((prev) => Math.max(0, prev - 1));
  };

  const handleConfirm = (e) => {
    e.preventDefault();
    for (let i = 0; i < STEPS.length; i += 1) {
      const err = validateStep(i);
      if (err) {
        setStep(i);
        setStepError(err);
        return;
      }
    }
    const payload = {
      village_id: villageId ? Number(villageId) : undefined,
      equipment_type: selectedRentals[0],
      equipment_types: selectedRentals,
      area_unit: areaUnit,
      area_value: Number(areaValue),
      area_acres: convertedAcres,
      crop,
      requested_date: requestedDate,
      notes: notes.trim() || undefined,
    };
    if (!isFarmer && farmerId) {
      payload.farmer_id = Number(farmerId);
    }
    onSubmit(payload);
  };

  const selectedRentalObjects = RENTAL_OPTIONS.filter((opt) =>
    selectedRentals.includes(opt.equipment_type)
  );

  return (
    <form onSubmit={handleConfirm} className="bw-form">
      {/* Horizontal 4-step progress indicator */}
      <div className="bw-stepper">
        {STEPS.map((label, idx) => {
          const isActive = idx === step;
          const isDone = idx < step;
          return (
            <div
              key={label}
              className={`bw-step${isActive ? ' bw-step--active' : ''}${isDone ? ' bw-step--done' : ''}`}
            >
              <div className="bw-step-circle">
                {isDone ? <Check size={14} /> : idx + 1}
              </div>
              <span className="bw-step-label">{label}</span>
            </div>
          );
        })}
      </div>

      {(stepError || apiError) && <ErrorBanner message={stepError || apiError} />}

      {/* STEP 1: SELECT RENTALS */}
      {step === 0 && (
        <>
          {isFarmer ? (
            <div className="bw-field">
              <label className="bw-label">Village</label>
              <select
                className="bw-select"
                value={villageId}
                onChange={(e) => setVillageId(e.target.value)}
              >
                <option value="">Select village</option>
                {villages.map((v) => (
                  <option key={getId(v)} value={String(getId(v))}>
                    {v.name} {v.district ? `(${v.district})` : ''}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="bw-row-2">
              <div className="bw-field">
                <label className="bw-label">
                  Farmer <span className="bw-req">*</span>
                </label>
                {farmers.length > 50 && (
                  <input
                    type="text"
                    className="bw-select"
                    placeholder="Search farmer by name, phone, or village..."
                    value={farmerSearch}
                    onChange={(e) => setFarmerSearch(e.target.value)}
                    style={{ marginBottom: 6 }}
                  />
                )}
                <select
                  className="bw-select"
                  value={farmerId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setFarmerId(nextId);
                    const found = farmers.find((f) => String(getId(f)) === nextId);
                    if (found?.village_id) setVillageId(String(found.village_id));
                    setStepError('');
                  }}
                >
                  <option value="">
                    {farmers.length > 100 && !farmerSearch.trim()
                      ? `Select farmer (showing first 100 of ${farmers.length})`
                      : 'Select farmer'}
                  </option>
                  {visibleFarmers.map((f) => (
                    <option key={getId(f)} value={String(getId(f))}>
                      {f.name || `Farmer #${getId(f)}`}
                      {f.village_name ? ` — ${f.village_name}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="bw-field">
                <label className="bw-label">Village</label>
                <select
                  className="bw-select"
                  value={villageId}
                  onChange={(e) => setVillageId(e.target.value)}
                >
                  <option value="">Select village</option>
                  {villages.map((v) => (
                    <option key={getId(v)} value={String(getId(v))}>
                      {v.name} {v.district ? `(${v.district})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="bw-section-head">
            <h4 className="bw-section-title">Select rentals (multiple allowed)</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="icon-btn"
                title="Refresh live availability & rates"
                aria-label="Refresh live availability and rates"
                onClick={() => fetchAvailability()}
                disabled={availLoading}
                style={{ width: 26, height: 26 }}
              >
                <RefreshCw size={13} />
              </button>
              <span className="bw-count-badge">{selectedRentals.length} selected</span>
            </div>
          </div>

          {availError && (
            <div style={{ marginBottom: 6 }}>
              <ErrorBanner message={availError} onRetry={() => fetchAvailability()} />
            </div>
          )}

          <div className="bw-rental-grid">
            {RENTAL_OPTIONS.map((item) => {
              const selected = selectedRentals.includes(item.equipment_type);
              const stats = availabilityMap[item.equipment_type];
              const hasFreshStats = Boolean(stats) && availDateLoaded === targetDate;
              const availCount = hasFreshStats ? Math.max(0, Number(stats.available ?? 0)) : null;
              const totalCount = hasFreshStats ? Math.max(0, Number(stats.total ?? 0)) : null;
              const noneAvailable = hasFreshStats && availCount <= 0;
              const noMachines = hasFreshStats && totalCount === 0;
              const keptSameEditingItem =
                Boolean(editingBooking) &&
                originalTypes.includes(item.equipment_type) &&
                targetDate === originalDate;
              const adjustedAvail =
                hasFreshStats && selected && !keptSameEditingItem
                  ? Math.max(0, availCount - 1)
                  : availCount;
              const isDisabled = isFarmer && noneAvailable && !selected && !keptSameEditingItem;
              const rateDisplay = formatRateRange(item.rate, stats);
              const unitDisplay = getBillingUnit(item.billing_unit, stats);
              return (
                <button
                  type="button"
                  key={item.equipment_type}
                  onClick={() => toggleRental(item.equipment_type)}
                  disabled={isDisabled}
                  aria-disabled={isDisabled}
                  className={`bw-rental-card${selected ? ' bw-rental-card--selected' : ''}${isDisabled ? ' bw-rental-card--disabled' : ''}`}
                >
                  <span className="bw-check">
                    <Check size={12} />
                  </span>
                  <div className="bw-rental-img-wrap">
                    <img src={item.image} alt={item.label} className="bw-rental-img" />
                  </div>
                  <div className="bw-rental-body">
                    <p className="bw-rental-name">{item.label}</p>
                    <p className="bw-rental-price">
                      {rateDisplay}{' '}
                      <span className="bw-rental-unit">/ {unitDisplay}</span>
                    </p>
                    <p
                      className="bw-rental-avail"
                      style={{
                        color: noneAvailable && !selected
                          ? '#8c3f31'
                          : hasFreshStats
                          ? '#1f6f43'
                          : 'var(--color-text-muted)',
                      }}
                    >
                      {!hasFreshStats && availLoading
                        ? 'Checking availability...'
                        : hasFreshStats
                        ? noneAvailable && !selected
                          ? noMachines
                            ? '0 / 0 available (none)'
                            : `0 / ${totalCount} available (full)`
                          : `${adjustedAvail} / ${totalCount} available`
                        : 'Availability unavailable'}
                    </p>
                    <span className="bw-rental-status">
                      {selected
                        ? 'Selected'
                        : isDisabled
                        ? 'Not available'
                        : 'Tap to select'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {selectedRentalObjects.length > 0 && (
            <div className="bw-summary-box">
              <p className="bw-summary-title">Selected Rentals</p>
              <div className="bw-chips">
                {selectedRentalObjects.map((item) => {
                  const stats = availabilityMap[item.equipment_type];
                  return (
                    <span key={item.equipment_type} className="bw-chip">
                      {item.label} — {formatRateRange(item.rate, stats)}/
                      {getBillingUnit(item.billing_unit, stats)}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* STEP 2: SELECT AREA */}
      {step === 1 && (
        <>
          <h4 className="bw-section-title">Choose one area unit</h4>
          <div className="bw-choice-grid">
            {[
              { id: 'acres', title: 'Acres', desc: 'Stored directly in acres' },
              { id: 'bighas', title: 'Bighas', desc: '1 Bigha = 0.625 Acres' },
            ].map((u) => {
              const active = areaUnit === u.id;
              return (
                <button
                  type="button"
                  key={u.id}
                  onClick={() => {
                    setAreaUnit(u.id);
                    setStepError('');
                  }}
                  className={`bw-choice-card${active ? ' bw-choice-card--selected' : ''}`}
                >
                  <div className="bw-choice-head">
                    <span>{u.title}</span>
                    {active && <Check size={18} color="var(--color-primary)" />}
                  </div>
                  <p className="bw-hint">{u.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="bw-field">
            <label className="bw-label">
              Enter Field Area ({areaUnit === 'bighas' ? 'Bighas' : 'Acres'}){' '}
              <span className="bw-req">*</span>
            </label>
            <input
              className="bw-input"
              type="number"
              min="0.01"
              step="any"
              value={areaValue}
              onChange={(e) => {
                setAreaValue(e.target.value);
                setStepError('');
              }}
              placeholder={areaUnit === 'bighas' ? 'e.g. 8' : 'e.g. 5'}
            />
          </div>

          {convertedAcres > 0 && (
            <div className="bw-summary-box">
              <p className="bw-summary-row">
                {areaUnit === 'bighas' ? (
                  <>
                    <strong>{areaValue} Bighas</strong> = <strong>{convertedAcres} Acres</strong>{' '}
                    (saved in database as acres)
                  </>
                ) : (
                  <>
                    Field area to be saved: <strong>{convertedAcres} Acres</strong>
                  </>
                )}
              </p>
            </div>
          )}
        </>
      )}

      {/* STEP 3: SELECT CROP */}
      {step === 2 && (
        <>
          <h4 className="bw-section-title">Select your crop</h4>
          <div className="bw-choice-grid">
            {CROP_CARDS.map((c) => {
              const active = crop === c.value;
              return (
                <button
                  type="button"
                  key={c.value}
                  onClick={() => {
                    setCrop(c.value);
                    setStepError('');
                  }}
                  className={`bw-choice-card bw-crop-card${active ? ' bw-choice-card--selected' : ''}`}
                >
                  <span className="bw-crop-emoji">{c.emoji}</span>
                  <p className="bw-crop-title">{c.label}</p>
                  <p className="bw-crop-sub">{c.subtitle}</p>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* STEP 4: REQUEST DATE + FINAL SUMMARY */}
      {step === 3 && (
        <>
          <div className="bw-field">
            <label className="bw-label">
              Requested Date <span className="bw-req">*</span>
            </label>
            <input
              className="bw-input"
              type="date"
              min={todayIST}
              value={requestedDate}
              onChange={(e) => {
                setRequestedDate(e.target.value);
                setStepError('');
              }}
            />
            <p className="bw-hint">Today ({todayIST}) and future dates are allowed.</p>
          </div>

          <div className="bw-field">
            <label className="bw-label">Notes (optional)</label>
            <textarea
              className="bw-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any preferred time or field instruction..."
            />
          </div>

          <div className="bw-summary-box">
            <p className="bw-summary-title">Booking Summary</p>
            <p className="bw-summary-row">
              <strong>Rentals:</strong>{' '}
              {selectedRentalObjects
                .map((r) => {
                  const stats = availabilityMap[r.equipment_type];
                  return `${r.label} (${formatRateRange(r.rate, stats)}/${getBillingUnit(r.billing_unit, stats)})`;
                })
                .join(', ')}
            </p>
            <p className="bw-summary-row">
              <strong>Area:</strong> {areaValue} {areaUnit}
              {areaUnit === 'bighas' ? ` → Stored as ${convertedAcres} acres` : ''}
            </p>
            <p className="bw-summary-row">
              <strong>Crop:</strong> {crop === 'wheat' ? '🌾 Wheat' : '🌱 Soyabean'}
            </p>
            <p className="bw-summary-row">
              <strong>Requested Date:</strong> {requestedDate}
            </p>
            {selectedRentalObjects.map((r) => {
              const stats = availabilityMap[r.equipment_type];
              if (!stats || availDateLoaded !== targetDate) {
                return (
                  <p key={r.equipment_type} className="bw-summary-row" style={{ color: 'var(--color-text-muted)' }}>
                    <strong>{r.label}:</strong> Checking availability for {targetDate}...
                  </p>
                );
              }
              const rawAvail = Number(stats.available ?? 0);
              const keptSameEditingItem =
                Boolean(editingBooking) &&
                originalTypes.includes(r.equipment_type) &&
                targetDate === originalDate;
              const adjustedAvail = keptSameEditingItem
                ? rawAvail
                : Math.max(0, rawAvail - 1);
              const none = !keptSameEditingItem && rawAvail <= 0;
              return (
                <p
                  key={r.equipment_type}
                  className="bw-summary-row"
                  style={{ color: none ? '#8c3f31' : '#1f6f43', fontWeight: 500 }}
                >
                  <strong>{r.label}:</strong> {adjustedAvail} / {stats.total} available on {targetDate}
                  {none
                    ? isFarmer
                      ? ' — not available. Please choose another date or go back to change rental.'
                      : ' — booking will wait in queue until a machine is free.'
                    : ''}
                </p>
              );
            })}
          </div>
        </>
      )}

      {/* Navigation Footer */}
      <div className="bw-footer">
        {step > 0 ? (
          <Button type="button" variant="outline" onClick={handleBack} disabled={submitting}>
            <ChevronLeft size={16} /> Back
          </Button>
        ) : (
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
        )}

        {step < STEPS.length - 1 ? (
          <Button key="bw-next-btn" type="button" onClick={handleNext} disabled={dateSyncPending}>
            Next <ChevronRight size={16} />
          </Button>
        ) : (
          <Button key="bw-submit-btn" type="submit" disabled={submitting || dateSyncPending}>
            {submitting ? 'Submitting...' : dateSyncPending ? 'Checking...' : editingBooking ? 'Update Booking' : 'Confirm Booking'}
          </Button>
        )}
      </div>
    </form>
  );
}

export default function BookingFormModal({
  isOpen,
  open,
  editingBooking,
  farmers = [],
  villages = [],
  submitting = false,
  apiError = '',
  error = '',
  onClearError,
  onClose,
  onSubmit,
}) {
  const { role } = useAuth();
  const isFarmer = role === ROLES.FARMER;
  const modalOpen = Boolean(isOpen ?? open);

  return (
    <Modal
      isOpen={modalOpen}
      onClose={onClose}
      title={editingBooking ? 'Edit Booking' : 'Create Booking'}
      subtitle="Select one or more rentals, enter field area, choose your crop, and pick a date."
      size="lg"
    >
      {modalOpen && (
        <WizardContent
          key={editingBooking?.id || 'new-booking-wizard'}
          editingBooking={editingBooking}
          farmers={farmers}
          villages={villages}
          isFarmer={isFarmer}
          submitting={submitting}
          apiError={apiError || error}
          onClearError={onClearError}
          onSubmit={onSubmit}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}
