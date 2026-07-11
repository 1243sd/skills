#!/bin/sh
set -e

# Step 1: Login with Apifox token if provided
if [ -n "$APIFOX_ACCESS_TOKEN" ]; then
  echo "Logging in to Apifox CLI..."
  apifox login --with-token "$APIFOX_ACCESS_TOKEN" 2>/dev/null
  # Clear the token from the environment
  unset APIFOX_ACCESS_TOKEN
  echo "Apifox login complete."
else
  echo "WARNING: APIFOX_ACCESS_TOKEN not set. Apifox CLI may not be authenticated."
fi

# Step 2: Verify authentication
echo "Verifying Apifox authentication..."
apifox whoami || echo "WARNING: Apifox CLI authentication check failed."

# Step 3: Start the MCP server
echo "Starting MCP Server..."
exec "$@"
