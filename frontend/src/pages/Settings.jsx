import PageHeader from '../components/PageHeader';
import InputField from '../components/InputField';
import Button from '../components/Button';
import { API_BASE_URL, endpoints } from '../services/api';

export default function Settings() {
  return (
    <div className="page">
      <PageHeader
        title="Settings"
        description="Configure business details and review frontend API connectivity settings."
        apiEndpoint={endpoints.settings}
      />

      <div className="grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Business Profile</h3>
              <p className="card-subtitle">Displayed on invoices and rental receipts</p>
            </div>
          </div>
          <div className="card-body">
            <div className="form-grid">
              <InputField
                label="Business Name"
                name="businessName"
                defaultValue="Dharti Agri Rentals"
                disabled
                fullWidth
              />
              <InputField
                label="Contact Phone"
                name="contactPhone"
                placeholder="+91 00000 00000"
                disabled
              />
              <InputField
                label="Email Address"
                name="contactEmail"
                type="email"
                placeholder="contact@example.com"
                disabled
              />
              <InputField
                label="Office Address"
                name="address"
                as="textarea"
                placeholder="Business address"
                fullWidth
                disabled
              />
            </div>
            <div className="form-footer">
              <Button variant="primary" disabled>
                Save Changes (API Required)
              </Button>
            </div>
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
                helperText="Set VITE_API_BASE_URL in frontend/.env to point to your backend server."
              />
              <InputField
                label="Default Currency"
                name="currency"
                value="INR (₹)"
                readOnly
              />
              <InputField
                label="Area Measurement Unit"
                name="areaUnit"
                value="Acres"
                readOnly
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
