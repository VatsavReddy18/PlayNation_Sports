# Deployment guide

The current build is a local SQLite app. Before public deployment, use a supported production database and migration workflow, configure HTTPS and a trusted reverse proxy, set `NODE_ENV=production`, configure email delivery for verification and password resets, add backups/restore and monitoring, and review privacy retention. The app uses same-site HttpOnly cookies and Origin checks for mutations, but needs deployment-specific CSRF, proxy, rate-limit and security review.

Razorpay integration is incomplete for production: live checkout requires `RAZORPAY_MODE=live`, production mode, and live credentials, but no live transaction or public webhook has been validated. Paid team registration is unsupported, and refunds are not automatically issued. Do not treat test-mode implementation as a production payment certification.
