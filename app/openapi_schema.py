"""
Print the API's OpenAPI schema as JSON, without starting a server or touching the database.
The frontend generates its TypeScript types from it:  cd design && pnpm gen:api
"""
import json

from app.main import app

if __name__ == "__main__":
    print(json.dumps(app.openapi(), indent=2, sort_keys=True))
