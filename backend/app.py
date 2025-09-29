import os
import json
import re
from dotenv import load_dotenv
from operator import itemgetter
import time
import sqlite3 # *** NEW IMPORT: For the database ***

# --- Flask Imports ---
from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash

# --- LangChain Imports ---
from langchain_community.llms import Replicate
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS
from langchain_core.prompts import PromptTemplate
from langchain_core.output_parsers import StrOutputParser

# =====================================================================================
# --- CONFIGURATION ---
# =====================================================================================
MOCK_API = False
# *** NEW: Path for our SQLite database file ***
DATABASE_PATH = 'database.db'
# =====================================================================================

# --- 1. INITIALIZE THE DATABASE (RUNS ONCE AT STARTUP) ---
def init_db():
    """Initializes the database and creates the users table if it doesn't exist."""
    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    # Create a table to store user credentials
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        )
    ''')
    conn.commit()
    conn.close()
    print("✅ Database initialized successfully.")

# Initialize the database when the app starts
init_db()

print("🚀 Starting backend server with Replicate...")

# --- 2. INITIALIZE LANGCHAIN COMPONENTS ---
if not MOCK_API:
    # ... (all of your LangChain and Replicate setup code remains exactly the same)
    load_dotenv()
    if not os.getenv("REPLICATE_API_TOKEN"):
        raise ValueError("REPLICATE_API_TOKEN must be set in your .env file.")
    print("⏳ Loading local embedding model and vector store...")
    embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    DB_SAVE_PATH = "faiss_index_fda"
    vectorstore = FAISS.load_local(DB_SAVE_PATH, embeddings, allow_dangerous_deserialization=True)
    replicate_llm = Replicate(
        model="meta/meta-llama-3-8b-instruct",
        model_kwargs={"temperature": 0.1, "max_new_tokens": 1024}
    )
    print("✅ Models and Vector Store loaded successfully.")
    def extract_clinical_info(case_description: str) -> dict | None:
        # --- UPDATED PROMPT: Accepts both structured and free-form queries ---
        extraction_prompt_template = """
        INSTRUCTION: You are an expert at parsing medical queries and case notes. Extract the key clinical information from the following input into a valid JSON object with three keys: "patient_data", "chronic_diseases", and "proposed_treatment". 
        - If the input is a general question or not a case description, do your best to infer or leave fields as empty strings.
        - Your output must be ONLY the JSON object and nothing else.
        User Input: "{case_description}"
        JSON Output:
        """
        prompt = PromptTemplate(template=extraction_prompt_template, input_variables=["case_description"])
        extraction_chain = prompt | replicate_llm | StrOutputParser()
        print("⏳ Extracting structured information via Replicate...")
        try:
            raw_output = extraction_chain.invoke({"case_description": case_description})
            match = re.search(r"\{.*\}", raw_output, re.DOTALL)
            if match:
                try:
                    return json.loads(match.group(0))
                except json.JSONDecodeError as je:
                    print(f"❌ JSON decode error: {je}")
                    print(f"❌ Problematic output: {match.group(0)}")
                    return None
            else:
                print(f"❌ No JSON object found in Replicate's output. Raw: {raw_output}")
                return None
        except Exception as e:
            print(f"❌ An error occurred during information extraction: {e}")
            return None
    def format_docs(docs):
        return "\n\n---\n\n".join(doc.page_content for doc in docs)
    rag_prompt_template = """
    INSTRUCTION: You are an expert clinical pharmacology assistant. Your task is to analyze a patient case or general medical query for potential drug and disease interactions based ONLY on the provided CONTEXT.

    **Patient Case/Query:**
    - Patient Data: {patient_data}
    - Chronic Condition(s): {chronic_diseases}
    - Proposed Treatment Plan: {proposed_treatment}

    **Your Structured Report:**
    Always provide the following sections, even if some are not applicable. Use the exact bold markdown headings as shown:

    **Conflict Analysis**
    (Explain the core conflict in 1-2 clear sentences. If not applicable, say "No direct conflict identified.")

    **Risk Factors**
    (List any risk factors found, or say "None identified.")

    **Precautions to be taken**
    (List key precautions, or say "No special precautions.")

    **Alternate drug suggestion**
    (Suggest alternatives if any, or say "No alternate suggestion.")

    CRITICAL RULES:
    - Use the bold markdown headings: **Conflict Analysis**, **Risk Factors**, **Precautions to be taken**, **Alternate drug suggestion**.
    - Each section MUST be clearly separated by a blank line.
    - Use markdown bullet points (`-`) for all lists.
    - Keep the entire report concise and professional.
    - Your response must ONLY contain the report itself, with no extra text before or after.

    CONTEXT:
    {context}
    ---
    **Begin Analysis:**
    """
    rag_prompt = PromptTemplate(template=rag_prompt_template, input_variables=["context", "patient_data", "chronic_diseases", "proposed_treatment"])
    rag_chain = (
        {
            "context": itemgetter("retriever_query") | vectorstore.as_retriever(search_kwargs={"k": 5}) | format_docs,
            "patient_data": itemgetter("patient_data"),
            "chronic_diseases": itemgetter("chronic_diseases"),
            "proposed_treatment": itemgetter("proposed_treatment")
        }
        | rag_prompt
        | replicate_llm
        | StrOutputParser()
    )
    print("✅ RAG chain created.")
else:
    print("✅ Running in MOCK_API mode.")

# =====================================================================================
# --- 3. CREATE THE FLASK APP ---
# =====================================================================================

app = Flask(__name__)
CORS(app) 

# =====================================================================================
# --- 4. USER AUTHENTICATION ENDPOINTS (NOW WITH SQLITE) ---
# =====================================================================================

@app.route('/signup', methods=['POST'])
def signup():
    data = request.get_json()
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({"error": "Email and password are required."}), 400

    email = data['email']
    # Hash the password for secure storage
    hashed_password = generate_password_hash(data['password'])

    try:
        conn = sqlite3.connect(DATABASE_PATH)
        cursor = conn.cursor()
        # The '?' placeholder prevents SQL injection attacks
        cursor.execute("INSERT INTO users (email, password) VALUES (?, ?)", (email, hashed_password))
        conn.commit()
    except sqlite3.IntegrityError:
        # This error occurs if the email (which is UNIQUE) already exists
        return jsonify({"error": "An account with this email already exists."}), 409
    finally:
        conn.close()

    return jsonify({"message": "Account created successfully!"}), 201

@app.route('/login', methods=['POST'])
def login():
    data = request.get_json()
    if not data or not data.get('email') or not data.get('password'):
        return jsonify({"error": "Email and password are required."}), 400

    email = data['email']
    password = data['password']

    conn = sqlite3.connect(DATABASE_PATH)
    cursor = conn.cursor()
    # Find the user by their email
    cursor.execute("SELECT password FROM users WHERE email = ?", (email,))
    user_record = cursor.fetchone() # Fetches one matching row
    conn.close()

    # Check if a user was found and if the password hash matches
    if user_record and check_password_hash(user_record[0], password):
        # In a real app, you would return a JWT token for session management
        return jsonify({"message": "Login successful!"}), 200
    else:
        return jsonify({"error": "Invalid email or password."}), 401

# =====================================================================================
# --- 5. CORE APPLICATION ENDPOINT ---
# =====================================================================================

@app.route('/analyze', methods=['POST'])
def analyze_case():
    # ... (the /analyze endpoint code remains exactly the same)
    data = request.get_json()
    if not data or 'case_description' not in data:
        return jsonify({"error": "Invalid input. 'case_description' key is required."}), 400
    user_input_statement = data['case_description']
    print(f"\nReceived new request: {user_input_statement[:50]}...")
    if MOCK_API:
        return jsonify({"report": "This is a mock response for testing.", "confidence": 85.50})
    patient_case = extract_clinical_info(user_input_statement)
    if not patient_case:
        return jsonify({"error": "Failed to extract clinical information from the text via Replicate. Please check your input or try again later."}), 500
    retriever_query = f"Interaction between {patient_case['proposed_treatment']} and {patient_case['chronic_diseases']}"
    try:
        docs_with_scores = vectorstore.similarity_search_with_relevance_scores(retriever_query, k=1)
        confidence_score = 0.0
        if docs_with_scores:
            score = docs_with_scores[0][1] 
            confidence = max(0, 1.0 - score) 
            confidence_score = float(round(confidence * 100, 2))
            print(f"✅ Retrieval successful. Best doc score: {score:.4f}, Confidence: {confidence_score}%")
        else:
            print("⚠️ No relevant documents found in the database.")
        response = rag_chain.invoke({
            "patient_data": patient_case["patient_data"],
            "chronic_diseases": patient_case["chronic_diseases"],
            "proposed_treatment": patient_case["proposed_treatment"],
            "retriever_query": retriever_query
        })
        print(f"✅ Analysis complete. Sending response.")
        return jsonify({"report": response, "confidence": confidence_score})
    except Exception as e:
        print(f"❌ An error occurred during RAG chain invocation: {e}")
        return jsonify({"error": "An internal error occurred during analysis."}), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)