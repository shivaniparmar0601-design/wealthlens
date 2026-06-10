# WealthLens — Deploy Guide

## Step 1 — Get a FREE Google AI API key (no credit card)

1. Go to https://aistudio.google.com/app/apikey
2. Sign in with your Google account
3. Click **Create API Key**
4. Copy the key

## Step 2 — Push to GitHub

Upload all these files to a GitHub repo named `wealthlens`

## Step 3 — Deploy on Vercel

1. Go to vercel.com → sign up with GitHub → Add New Project → import `wealthlens`
2. Before clicking Deploy, expand **Environment Variables** and add:
   - Name: `GOOGLE_AI_KEY`
   - Value: the key you copied from Google AI Studio
3. Click **Deploy**

Your live URL will be ready in ~1 minute.
