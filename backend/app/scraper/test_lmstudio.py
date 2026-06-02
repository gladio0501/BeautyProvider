import os
from dotenv import load_dotenv
from app.scraper.extractor import LLMExtractor

load_dotenv()

def test_direct_lmstudio():
    print("=" * 60)
    print("LM STUDIO DIRECT CONNECTION DIAGNOSTIC")
    print("=" * 60)
    
    extractor = LLMExtractor()
    print(f"Provider:  {extractor.provider}")
    print(f"Base URL:  {extractor.base_url}")
    print(f"API Key:   {extractor.api_key}")
    print(f"Model:     {extractor.model}\n")

    test_markdown = """
# Testowy Gabinet Piękności Mokotów
Telefon: +48 777 555 333
Strona www: https://test-mokotow.pl

## Cennik
* **Manicure Hybrydowy** - 100.00 PLN
* **Pedicure Klasyczny** - 130.00 PLN

## Opinie
* **Karolina Nowak** (Ocena: 5/5): "Fantastyczne paznokcie, bardzo miła obsługa."
* **Marek Kowalski** (Ocena: 4.5/5): "Szybko, czysto i profesjonalnie."
"""

    print("Sending mock request to LM Studio (this will test if your local model responds)...")
    
    # We temporarily disable the fallback to see the raw error if it fails
    try:
        # Construct message payload directly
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
            '    {"name": "Service Name", "price": 100.0}\n'
            "  ],\n"
            '  "reviews": [\n'
            '    {"author": "Name", "rating": 5.0, "text": "Review comment", "timestamp": "ISO Date"}\n'
            "  ]\n"
            "}"
        )

        kwargs = {
            "model": extractor.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Extract details from this markdown:\n\n{test_markdown}"}
            ],
            "temperature": 0.1,
            "timeout": 60
        }
        if extractor.provider != "lmstudio":
            kwargs["response_format"] = {"type": "json_object"}

        response = extractor.client.chat.completions.create(**kwargs)
        
        result_text = response.choices[0].message.content
        print("\n[+] SUCCESS! LM Studio responded:")
        print("-" * 60)
        print(result_text)
        print("-" * 60)
    except Exception as e:
        print(f"\n[-] ERROR: Failed to get response from LM Studio: {e}")
        print("Suggestions:")
        print("1. Verify that LM Studio is running on your local network.")
        print(f"2. Ensure the base URL '{extractor.base_url}' is accessible (e.g. try pinging {extractor.base_url.split('/v1')[0].replace('http://', '')}).")
        print("3. Check if the model name match is correct.")

if __name__ == "__main__":
    test_direct_lmstudio()
