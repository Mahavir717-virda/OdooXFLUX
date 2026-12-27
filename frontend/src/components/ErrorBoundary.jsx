import { Component } from 'react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected display error occurred.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#F8F7F2',
            padding: 24,
          }}
        >
          <div
            style={{
              maxWidth: 460,
              width: '100%',
              background: '#FFFFFF',
              border: '1px solid #E8E6DF',
              borderRadius: 12,
              padding: 28,
              boxShadow: '0 4px 16px rgba(20, 61, 40, 0.06)',
              textAlign: 'center',
            }}
          >
            <h1 style={{ margin: '0 0 8px', fontSize: 20, color: '#143d28' }}>
              Something went wrong
            </h1>
            <p style={{ margin: '0 0 18px', fontSize: 14, color: '#5c6358' }}>
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                background: '#143d28',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: 8,
                padding: '10px 18px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
