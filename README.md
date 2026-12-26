# NUVYRA

**Smart Waste Collection & Recycling Platform**

NUVYRA is a role-based waste collection and recycling management platform designed to connect customers, waste collection operators, and administrators through an organized digital workflow.

The platform helps customers submit waste collection requests, allows administrators to manage collection operations, and enables operators to handle pickups and record recycling results.

## Key Features

### Customer
- Register and manage a customer account.
- Browse active waste categories and collection areas.
- Submit waste collection requests with estimated weights and pickup details.
- Track collection request status.
- View collection and payment information.
- Pay collection fees through Stripe Checkout.
- Receive platform notifications.
- Update profile information and profile image.
- Get recycling guidance through the Gemini AI Assistant.

### Operator
- Access an operator dashboard.
- View assigned collection requests.
- Manage pickup scheduling and collection workflow.
- Record actual collected waste weights.
- Record recyclable and non-recyclable waste weights.
- Update collection progress.
- Manage profile information and profile image.

### Administrator
- Access the administration dashboard.
- Manage operators and their account status.
- Manage waste categories and collection areas.
- Review customer collection requests.
- Approve or reject collection requests.
- Assign active operators to approved requests.
- Monitor collection and payment activities.
- Manage profile information and profile image.

## Collection Workflow

1. A customer selects active waste categories and submits a collection request with estimated weights and pickup details.
2. The request is created with the `REQUESTED` status and `UNPAID` payment status.
3. An administrator reviews the request and either approves it with an assigned operator or rejects it with a reason.
4. The assigned operator schedules and collects the waste.
5. The operator records actual collected weights for each category.
6. The system calculates the final collection fee using actual collected weights and saved category price snapshots.
7. The customer completes payment through Stripe Checkout.
8. After successful payment, the operator records recyclable and non-recyclable weights.
9. The collection request is marked completed after all required recycling records are processed.

## Technology Stack

### Frontend
- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- Radix UI
- Lucide React
- Sonner

### Backend
- Node.js
- Express.js 5
- TypeScript
- MongoDB
- Mongoose
- Better Auth
- Zod

### Integrations
- Stripe Checkout – Payment processing
- Google Gemini AI – Recycling guidance assistant
- Cloudinary – Image uploads and storage

## Project Structure

```text
nuvyra/
├── client/                 # Next.js frontend
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   ├── components/
│   │   └── ...
│   └── package.json
│
├── server/                 # Express.js backend
│   ├── src/
│   │   ├── config/
│   │   ├── modules/
│   │   ├── models/
│   │   ├── middleware/
│   │   ├── scripts/
│   │   └── ...
│   ├── .env.example
│   └── package.json
│
├── docs/                   # Project documentation
│
└── README.md
```

## Deployment

### Live Application

- **Frontend:** [NUVYRA Live](https://nuvyra-client.onrender.com)
- **Backend API Base URL:** `https://nuvyra-server.onrender.com`

The frontend is deployed on Render. The backend API is configured as the frontend's remote API service.

### Deployment Environment

Configure the production environment variables in the respective hosting services. Never expose secret keys or credentials in the repository.
## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB database
- Google Gemini API key
- Cloudinary account
- Stripe account for payment integration

### 1. Clone the Repository

```bash
git clone https://github.com/md-rakib-hasan1/nuvyra-smart-waste-management.git

cd nuvyra-smart-waste-management
```

### 2. Configure the Backend

```bash
cd server
npm install
```

Create a `.env` file using the example:

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

Configure the required environment variables:

| Variable | Description |
|---|---|
| `PORT` | Backend server port |
| `NODE_ENV` | Application environment |
| `MONGODB_URI` | MongoDB connection string |
| `BETTER_AUTH_SECRET` | Better Auth secret |
| `BETTER_AUTH_URL` | Backend application URL |
| `BETTER_AUTH_TRUSTED_ORIGINS` | Trusted frontend origins |
| `INITIAL_ADMIN_NAME` | Initial administrator name |
| `INITIAL_ADMIN_EMAIL` | Initial administrator email |
| `INITIAL_ADMIN_PASSWORD` | Initial administrator password |
| `STRIPE_SECRET_KEY` | Stripe secret API key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret |
| `STRIPE_CURRENCY` | Payment currency |
| `STRIPE_CHECKOUT_SUCCESS_URL` | Successful payment redirect URL |
| `STRIPE_CHECKOUT_CANCEL_URL` | Cancelled payment redirect URL |
| `GEMINI_API_KEY` | Google Gemini API key |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

Google OAuth credentials (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`) can also be configured when enabling Google authentication.

Never commit your actual `.env` file or expose API keys and credentials.

### 3. Start the Backend

From the `server` directory:

```bash
npm run dev
```

The backend development server runs at:

```text
http://localhost:5000
```

### 4. Configure the Frontend

Open a separate terminal:

```bash
cd client
npm install
```

Create a `.env.local` file in the `client` directory:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

### 5. Start the Frontend

From the `client` directory:

```bash
npm run dev
```

Open the application:

```text
http://localhost:3000
```

## Available Scripts

### Frontend (`client`)

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |

### Backend (`server`)

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Compile TypeScript |
| `npm run start` | Start the production server |
| `npm run typecheck` | Check TypeScript types |
| `npm run setup:admin` | Run the initial administrator setup script |

## AI Recycling Assistant

NUVYRA integrates Google Gemini AI to provide customers with general recycling guidance, waste preparation information, and waste reduction suggestions.

The assistant uses active NUVYRA waste categories as context and provides guidance about the platform's collection workflow.

It does not access private customer records or perform collection and payment operations.

## Payment Integration

NUVYRA uses Stripe Checkout for collection fee payments. The backend calculates the final fee based on actual collected waste weights and saved category price snapshots.

Stripe test mode can be used during development.

## Security

- Role-based access control.
- Authenticated API endpoints.
- Request validation using Zod.
- Security headers and rate limiting.
- Environment-based configuration.
- Protected administrative and operator operations.

## License

This project was developed as a Smart Waste Collection & Recycling Platform assignment.
