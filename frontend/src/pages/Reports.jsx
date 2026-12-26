import { useState } from 'react';
import PageHeader from '../components/PageHeader';
import OperatorWagesPanel from '../components/OperatorWagesPanel';
import SubsidyPanel from '../components/SubsidyPanel';
import EmiPanel from '../components/EmiPanel';

export default function Reports() {
  const [activeTab, setActiveTab] = useState('wages');

  return (
    <div className="page">
      <PageHeader
        title="Wages, Subsidies & Reports"
        description="Manage operator wage payouts, harvester subsidy claims, and tractor loan EMIs."
      />

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'wages' ? 'active' : ''}`}
          onClick={() => setActiveTab('wages')}
        >
          Operator Wages
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'subsidies' ? 'active' : ''}`}
          onClick={() => setActiveTab('subsidies')}
        >
          Subsidy Tracking
        </button>
        <button
          type="button"
          role="tab"
          className={`tab-btn ${activeTab === 'emis' ? 'active' : ''}`}
          onClick={() => setActiveTab('emis')}
        >
          Loan EMIs
        </button>
      </div>

      {activeTab === 'wages' ? (
        <OperatorWagesPanel />
      ) : activeTab === 'subsidies' ? (
        <SubsidyPanel />
      ) : (
        <EmiPanel />
      )}
    </div>
  );
}
