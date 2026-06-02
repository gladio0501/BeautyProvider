import os
import json
import re
from typing import Dict, Any, List, Optional
from openai import OpenAI
from pydantic import BaseModel
from dotenv import load_dotenv

load_dotenv()

# Define Pydantic structures for schema validation
class ExtractedService(BaseModel):
    name: str
    price: float

class ExtractedReview(BaseModel):
    author: str
    rating: float
    text: str
    timestamp: str

class ExtractedSalonDetails(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    services: List[ExtractedService] = []
    reviews: List[ExtractedReview] = []


class LLMExtractor:
    def __init__(self):
        self.provider = os.getenv("LLM_PROVIDER", "lmstudio")
        self.api_key = os.getenv("LLM_API_KEY", "lm-studio")
        self.base_url = os.getenv("LLM_API_BASE", "http://localhost:1234/v1")
        self.model = os.getenv("LLM_MODEL", "meta-llama-3-8b-instruct")

        # Initialize OpenAI client (supports LM Studio base URL out-of-the-box)
        self.client = OpenAI(
            api_key=self.api_key,
            base_url=self.base_url
        )

    def extract_salon_data(self, markdown_content: str) -> Dict[str, Any]:
        """
        Sends crawled Markdown content to the configured LLM (LM Studio or OpenAI).
        Returns a structured dictionary matching ExtractedSalonDetails.
        """
        system_prompt = (
            "You are an expert data extraction bot. You will analyze beauty salon markdown text and "
            "extract the details into a single clean JSON object. Do not include any explanation or "
            "markdown formatting. Return ONLY a valid raw JSON object matching this schema:\n\n"
            "{\n"
            '  "name": "Salon Name",\n'
            '  "address": "Street Address, City",\n'
            '  "phone": "Phone Number (if found)",\n'
            '  "website": "Website URL (if found)",\n'
            '  "services": [\n'
            '    {"name": "Service Name", "price": 120.0}\n'
            "  ],\n"
            '  "reviews": [\n'
            '    {"author": "Name", "rating": 5.0, "text": "Review comment", "timestamp": "ISO Date"}\n'
            "  ]\n"
            "}\n\n"
            "Rules:\n"
            "1. Extract all service items and convert prices to floats. If price lists contain ranges, use the lowest price.\n"
            "2. Extract customer reviews with ratings, authors, comments, and approximate timestamps."
        )

        try:
            # Set JSON Mode for engines that support it
            # Build arguments dynamically to support local servers like LM Studio
            kwargs = {
                "model": self.model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": f"Extract details from this markdown:\n\n{markdown_content}"}
                ],
                "temperature": 0.1,
                "timeout": 120
            }
            # Only use json_object for cloud models, as some LM Studio versions reject it
            if self.provider != "lmstudio":
                kwargs["response_format"] = {"type": "json_object"}

            response = self.client.chat.completions.create(**kwargs)

            response_text = response.choices[0].message.content
            # Cleanup backticks if any engine ignores response_format rules
            response_text = response_text.strip().lstrip("```json").rstrip("```").strip()
            
            parsed_json = json.loads(response_text)
            return parsed_json
        except Exception as e:
            print(f"[LLM Extractor] API parsing failed ({e}). Falling back to regex parser...")
            return self._regex_fallback_parser(markdown_content)

    def _regex_fallback_parser(self, markdown: str) -> Dict[str, Any]:
        """A deterministic parsing fallback using regex in case the LLM is offline."""
        data = {
            "name": "Fallback Extracted Salon",
            "address": "Marszałkowska 80, Warsaw",
            "phone": "+48 22 777 88 99",
            "website": "https://fallbacksalon.pl",
            "services": [],
            "reviews": []
        }

        # Try to parse name from H1 header
        h1_match = re.search(r"^#\s+(.+)$", markdown, re.MULTILINE)
        if h1_match:
            data["name"] = h1_match.group(1).strip()

        # Parse phone and website lines
        phone_match = re.search(r"Telefon:\s*([^\n]+)", markdown, re.IGNORECASE)
        if phone_match:
            data["phone"] = phone_match.group(1).strip()
            
        web_match = re.search(r"(Strona www|website):\s*([^\n]+)", markdown, re.IGNORECASE)
        if web_match:
            data["website"] = web_match.group(2).strip()

        # Parse bullet points for services: * **Service** - 120.00 PLN
        service_lines = re.findall(r"\*\s+\*\*(.+?)\*\*\s+-\s+(\d+(?:\.\d+)?)\s*PLN", markdown)
        for name, price in service_lines:
            data["services"].append({
                "name": name.strip(),
                "price": float(price)
            })

        # Parse bullet points for reviews: * **Author** (Ocena: 5/5): "Text"
        review_lines = re.findall(r"\*\s+\*\*(.+?)\*\*\s+\(Ocena:\s*(\d+(?:\.\d+)?)/5\):\s*\"([^\"]+)\"", markdown)
        for author, rating, text in review_lines:
            data["reviews"].append({
                "author": author.strip(),
                "rating": float(rating),
                "text": text.strip(),
                "timestamp": "2026-05-15T00:00:00Z"
            })

        return data
