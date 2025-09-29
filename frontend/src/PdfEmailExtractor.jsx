import React, { useState } from "react";

const styles = `
.pdf-email-extractor {
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 4px 18px rgba(0,0,0,0.07);
  padding: 2rem;
  max-width: 420px;
  margin: 2rem auto;
  border: 1px solid #e5e7eb;
}
.pdf-email-extractor h2 {
  margin-top: 0;
  font-size: 1.3rem;
  color: #1d4ed8;
  margin-bottom: 1.2rem;
}
.pdf-email-extractor input[type="file"] {
  margin-bottom: 1rem;
}
.pdf-email-extractor button {
  background: linear-gradient(45deg, #1D4ED8, #10B981);
  color: #fff;
  border: none;
  border-radius: 8px;
  padding: 0.7rem 1.3rem;
  font-weight: 600;
  cursor: pointer;
  margin-top: 0.5rem;
  transition: background 0.2s;
}
.pdf-email-extractor button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.pdf-email-extractor .result-list {
  margin-top: 1.2rem;
  padding-left: 1.2rem;
}
.pdf-email-extractor .error {
  color: #d8000c;
  background: #ffd2d2;
  border-radius: 6px;
  padding: 0.7rem 1rem;
  margin-top: 1rem;
  font-size: 0.98rem;
}
`;

const PdfEmailExtractor = () => {
  const [file, setFile] = useState(null);
  const [emails, setEmails] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleFileChange = (e) => {
    setFile(e.target.files && e.target.files[0]);
    setEmails([]);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setEmails([]);
    setError("");
    if (!file) {
      setError("Please select a PDF file.");
      return;
    }
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("http://localhost:5000/api/pdf/process", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to process PDF.");
      setEmails(data.emails || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>{styles}</style>
      <div className="pdf-email-extractor">
        <h2>Extract Emails from PDF</h2>
        <form onSubmit={handleSubmit}>
          <input
            type="file"
            accept="application/pdf"
            onChange={handleFileChange}
            disabled={loading}
          />
          <br />
          <button type="submit" disabled={loading || !file}>
            {loading ? "Processing..." : "Upload & Extract"}
          </button>
        </form>
        {error && <div className="error">{error}</div>}
        {emails.length > 0 && (
          <div>
            <strong>Found {emails.length} email{emails.length > 1 ? "s" : ""}:</strong>
            <ul className="result-list">
              {emails.map((email, idx) => (
                <li key={idx}>{email}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </>
  );
};

export default PdfEmailExtractor;
