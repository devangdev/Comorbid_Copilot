import os
import requests
import time
import json
from dotenv import load_dotenv

# --- LangChain Imports ---
from langchain.docstore.document import Document
from langchain.text_splitter import RecursiveCharacterTextSplitter
# Use the new local embedding model and FAISS
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import FAISS

print("🚀 Starting database creation using local embedding model...")

# Define the base URL for the openFDA API
BASE_URL = "https://api.fda.gov/drug/label.json"

def fetch_drug_labels(drug_list: list[str]) -> list[Document]:
    """Fetches official drug labels from the openFDA API."""
    all_documents = []
    for drug_name in drug_list:
        print(f"🔗 Querying API for: {drug_name}...")
        api_url = f'{BASE_URL}?search=openfda.brand_name:"{drug_name.upper()}"&limit=1'
        try:
            response = requests.get(api_url, timeout=15)
            response.raise_for_status()
            data = response.json()
            if "results" in data and data["results"]:
                label = data["results"][0]
                content_pieces = []
                brand_name = label.get("openfda", {}).get("brand_name", ["Unknown Brand"])[0]
                content_pieces.append(f"Drug Label for: {brand_name}")
                if 'warnings' in label: content_pieces.append("Warnings: " + ' '.join(label['warnings']))
                if 'drug_interactions' in label: content_pieces.append("Drug Interactions: " + ' '.join(label['drug_interactions']))
                if 'adverse_reactions' in label: content_pieces.append("Adverse Reactions: " + ' '.join(label['adverse_reactions']))
                if 'contraindications' in label: content_pieces.append("Contraindications: " + ' '.join(label['contraindications']))
                full_content = "\n\n".join(content_pieces)
                doc = Document(page_content=full_content, metadata={"source": "openFDA API", "drug_name": brand_name})
                all_documents.append(doc)
                print(f"  -> Successfully processed label for {brand_name}.")
            else:
                print(f"  -> Warning: No results found for {drug_name}.")
        except requests.RequestException as e:
            print(f"  -> ❌ Error fetching data for {drug_name}: {e}")
        time.sleep(1)
    return all_documents
#Define Target Drugs
target_drugs = [
    # Original List
    "Lisinopril", "Metformin", "Ibuprofen", "Hydrochlorothiazide", "Allopurinol", "Amoxicillin",

    # Phase 1: Common Medications
    "Atorvastatin", "Rosuvastatin", "Simvastatin", "Metoprolol", "Atenolol",
    "Amlodipine", "Losartan", "Azithromycin", "Ciprofloxacin", "Sertraline", "Fluoxetine",

    # Phase 2: High-Risk & OTC
    "Warfarin", "Digoxin", "Lithium", "Phenytoin", "Aspirin", "Acetaminophen",
    "Diphenhydramine", "Omeprazole",

    # Phase 3: Specialty Examples
    "Levothyroxine", "Glipizide", "Tramadol", "Gabapentin"
]

# Fetch the data from the API
all_documents = fetch_drug_labels(target_drugs)

if not all_documents:
    print("❌ No documents were fetched. Exiting.")
else:
    print(f"\n📚 Total documents fetched: {len(all_documents)}")
    text_splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
    all_chunks = text_splitter.split_documents(all_documents)
    print(f"Split documents into {len(all_chunks)} chunks.")

    # --- THIS IS THE KEY CHANGE ---
    # Initialize a free, local embedding model from HuggingFace
    # It will download the model (~200MB) the first time it's run.
    print("⏳ Initializing local embedding model (may download on first run)...")
    embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    print("✅ Local embedding model loaded.")

    print("⏳ Creating vector store from documents (this may take a moment)...")
    vectorstore = FAISS.from_documents(all_chunks, embeddings)
    
    # Save the FAISS index. The name can be the same.
    DB_SAVE_PATH = "faiss_index_fda"
    vectorstore.save_local(DB_SAVE_PATH)
    print(f"✅ Vector store created and saved to '{DB_SAVE_PATH}' successfully.")
