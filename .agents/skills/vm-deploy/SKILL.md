---
name: vm-deploy
description: >-
  Deploy and update the Spotify Toolkit application on the Oracle Cloud
  Ubuntu VM (152.67.91.217 / https://toolify.ddns.net) using SSH, 2GB Swap protection,
  Nginx static asset serving (Option A), and PM2 process management. Use this skill
  whenever the user asks to deploy, update, check status, or promote branches on the VM.
---

# Oracle Cloud VM Deployment Skill (`vm-deploy`)

This skill automates deploying and updating **Spotify Toolkit** on the Oracle Cloud Ubuntu VM (`ubuntu@152.67.91.217`, domain `https://toolify.ddns.net`).

---

## 1. Production Architecture Overview (Option A)

| Component | Configuration |
| :--- | :--- |
| **Cloud Host** | Oracle Cloud `VM.Standard.E2.1.Micro` (`152.67.91.217`, Ubuntu 20.04, 1 GB RAM + 2 GB `/swapfile`) |
| **Domain & SSL** | `https://toolify.ddns.net` (No-IP DDNS `A` record $\rightarrow$ `152.67.91.217`, Let's Encrypt Certbot SSL) |
| **SSH Key** | `C:\Users\moham\OneDrive\Desktop\spotifytoolkit2\ssh-key-2026-06-05.key` |
| **VM Repo Path** | `/home/ubuntu/spotifytoolkit` (`https://github.com/Mhamed-ali/SpotifyToolkit.git`) |
| **Web Server (Nginx)** | `/etc/nginx/sites-available/toolify` serves `/home/ubuntu/spotifytoolkit/client/dist` directly and proxies `/login`, `/callback`, `/api/auth/*`, and `/health` to `http://127.0.0.1:8888`. Its settings are in [toolify.conf](./nginx/toolify.conf) |
| **Process Manager** | PM2 (`spotify-toolkit`) running `server/index.js` on `PORT=8888`, `USE_HTTPS=false` |

---

## 2. Standard Deployment Workflow

The live site always runs the `production` branch. Every new feature starts from `production` on its own branch, and is merged back into `production` when it is approved.

### Step 1: Merge the Feature & Push `production`
Start a feature:
```powershell
git checkout production
git pull --ff-only origin production
git checkout -b <feature-name>
```
When the feature is approved and all tests pass (on GitHub under Actions, or with `npm test` and `npm run test:screens`), bring it into `production` and push:
```powershell
git checkout production
git merge <feature-name>
npm test
git push origin production
```

### Step 2: Run the Automated VM Deployment Script
Execute the helper script [deploy-vm.ps1](./scripts/deploy-vm.ps1) from the workspace root:
```powershell
powershell -ExecutionPolicy Bypass -File .agents/skills/vm-deploy/scripts/deploy-vm.ps1
```
It deploys `production` unless another branch is given with `-Branch "<branch-name>"`.

---

## 3. What the Deployment Script Does on the VM

It stops at the first step that fails, says `Deployment FAILED`, and returns the exit code of the VM.

1. **2 GB Swap Guard:** Checks if `/swapfile` is active (`swapon --show`). If not, creates and enables a 2 GB swapfile (`/swapfile`) and persists it in `/etc/fstab` so `vite build` never triggers an Out-Of-Memory (OOM) crash on the 1 GB RAM VM.
2. **Repository Sync:** Clones `/home/ubuntu/spotifytoolkit` if missing, fetches `origin`, checks out the requested branch (default: `production`), and resets cleanly to `origin/<branch>`.
3. **Environment Configuration (`server/.env`):** Leaves the file as it is when it already has a `SPOTIFY_CLIENT_ID`, so change settings of the live site in that file on the VM. Otherwise it writes the file with the Spotify credentials from `/home/ubuntu/SpotifyToolkit2.0/.env.local`, and with the settings below. On a VM that has neither, fill in `server/.env` by hand.
   - `PORT=8888`
   - `HOST=127.0.0.1`
   - `USE_HTTPS=false` (Nginx terminates Let's Encrypt TLS on port 443)
   - `LOG_LEVEL=info`
   - `FRONTEND_URI=https://toolify.ddns.net`
   - `REDIRECT_URI`: the `SPOTIFY_REDIRECT_URI` of the old file, or else `https://toolify.ddns.net/api/auth/callback`
4. **Dependencies, Unit Tests & Production Build:**
   - Installs `server` and `client` npm packages.
   - Runs `npm test` in both `server/` and `client/`. When a test fails, the live site keeps running the old version.
   - Builds `client/dist` with `NODE_OPTIONS="--max-old-space-size=768" npm run build`.
5. **Nginx Static + Reverse Proxy Setup:** Copies [toolify.conf](./nginx/toolify.conf) to `/etc/nginx/sites-available/toolify`, so change the settings in that file and not on the VM. Validates with `sudo nginx -t`, and if that fails, puts the old file back and stops. Then renews the Let's Encrypt certificate if it is due (`certbot renew`), and reloads Nginx (`sudo systemctl reload nginx`).
6. **PM2 Reload:** Starts or restarts the `spotify-toolkit` Express backend on port `8888` and saves the PM2 process list (`pm2 save`). Then waits until `/health` answers.

---

## 4. Verification & Health Checks

After running the deployment, always verify:
1. **Local VM Health Endpoint:**
   ```powershell
   ssh -i "C:\Users\moham\OneDrive\Desktop\spotifytoolkit2\ssh-key-2026-06-05.key" ubuntu@152.67.91.217 "curl -s http://127.0.0.1:8888/health && pm2 status"
   ```
2. **Public HTTPS Domain:**
   ```powershell
   curl.exe -s https://toolify.ddns.net/health
   ```
   Expected JSON: `{"message":"Spotify Toolkit Auth Server is running","providers":{"spotify":true}}`
3. **Compression, caching and headers:**
   ```powershell
   curl.exe -s -o NUL -D - -H "Accept-Encoding: gzip" https://toolify.ddns.net/
   ```
   The answer has `Content-Encoding: gzip`, `Cache-Control: no-cache`, `X-Frame-Options: DENY` and `Strict-Transport-Security`.

---

## 5. Security Updates of the VM

The normal support of Ubuntu 20.04 ended in May 2025. It still gets security updates with **Ubuntu Pro**, which is free on up to five machines. Check it on the VM:

```bash
pro status
```

If it says that the machine is not attached, the VM gets no security updates. Ask the user first, because it needs their own Ubuntu account, and the updates change the VM:

1. Run `sudo pro attach` on the VM. It shows a code, which the user enters at [ubuntu.com/pro/attach](https://ubuntu.com/pro/attach) with their own account. This switches the security updates on.
2. Install what is waiting: `sudo apt update && sudo apt upgrade`.
3. Restart the VM if `/var/run/reboot-required` exists. Make sure that PM2 starts with the VM first (`pm2 startup` and `pm2 save`), then check the site as in part 4.

The other way is a newer Ubuntu, on a new VM next to the old one.
