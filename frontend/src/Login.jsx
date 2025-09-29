import React, { useState } from "react";

// The CSS is the same as before
const componentStyles = `
  .auth-modal-overlay {
    position: fixed; top: 0; left: 0; width: 100%; height: 100%;
    background: rgba(0, 0, 0, 0.6); display: flex;
    justify-content: center; align-items: center; z-index: 1000;
  }
  .auth-modal-content {
    background: #fff; padding: 30px; border-radius: 8px;
    width: 100%; max-width: 400px; position: relative;
    box-shadow: 0 5px 15px rgba(0,0,0,0.3);
  }
  .auth-modal-close {
    position: absolute; top: 15px; right: 15px; background: none;
    border: none; font-size: 24px; cursor: pointer; color: #888;
  }
  .auth-form h2 {
    margin-top: 0; margin-bottom: 20px; color: #333; text-align: center;
  }
  .auth-form-group { margin-bottom: 15px; }
  .auth-form-group label {
    display: block; margin-bottom: 5px; font-weight: bold; color: #555;
  }
  .auth-form-group input {
    width: 100%; padding: 10px; border: 1px solid #ccc;
    border-radius: 4px; box-sizing: border-box;
  }
  .auth-submit-btn {
    width: 100%; padding: 12px; background: #007bff; color: white;
    border: none; border-radius: 4px; cursor: pointer;
    font-size: 16px; font-weight: bold;
  }
  .auth-submit-btn:hover { background: #0056b3; }
  .auth-submit-btn:disabled { background: #0056b3; opacity: 0.7; cursor: not-allowed; }
  .auth-error-message {
    color: #D8000C; background-color: #FFD2D2; border: 1px solid;
    margin-top: 15px; padding: 10px; border-radius: 4px; text-align: center;
  }
`;

const Login = ({ onClose, onLogin }) => {
  // State for form inputs, loading, and errors
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setError(""); // Clear previous errors
    setIsLoading(true);

    try {
      const response = await fetch("http://127.0.0.1:5000/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      
      const data = await response.json();

      if (!response.ok) {
        // Handle errors from the backend (e.g., "Invalid credentials")
        throw new Error(data.error || "Something went wrong");
      }
      
      // On success
      alert("Login successful!"); // Placeholder for success
      if (onLogin) onLogin(email); // Set user in App
      onClose(); // Close the modal

    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <style>{componentStyles}</style>
      <div className="auth-modal-overlay" onClick={onClose}>
        <div className="auth-modal-content" onClick={(e) => e.stopPropagation()}>
          <button className="auth-modal-close" onClick={onClose}>&times;</button>
          <form className="auth-form" onSubmit={handleFormSubmit}>
            <h2>Login</h2>
            <div className="auth-form-group">
              <label htmlFor="email">Email</label>
              <input 
                type="email" id="email" required 
                value={email} onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="auth-form-group">
              <label htmlFor="password">Password</label>
              <input 
                type="password" id="password" required
                value={password} onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {/* Display error message if it exists */}
            {error && <div className="auth-error-message">{error}</div>}
            <button type="submit" className="auth-submit-btn" disabled={isLoading}>
              {isLoading ? "Logging in..." : "Login"}
            </button>
          </form>
        </div>
      </div>
    </>
  );
};

export default Login;