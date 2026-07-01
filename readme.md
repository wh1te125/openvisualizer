Goal

Build a code intelligence and architecture visualization platform that automatically converts a real codebase into an interactive graph.

Think of:

TensorFlow graph visualizer
LangGraph visualizer
React DevTools component tree
Dependency graph tools

combined into a single system.

High Level Architecture
                    ┌─────────────────┐
                    │ Project Loader  │
                    └────────┬────────┘
                             │
                             ▼
                    ┌─────────────────┐
                    │ Code Analyzer   │
                    └────────┬────────┘
                             │
         ┌───────────────────┼───────────────────┐
         ▼                   ▼                   ▼

 ┌─────────────┐    ┌─────────────┐    ┌─────────────┐
 │ Frontend    │    │ Backend     │    │ Agent/Tool  │
 │ Analyzer    │    │ Analyzer    │    │ Analyzer    │
 └──────┬──────┘    └──────┬──────┘    └──────┬──────┘
         │                 │                 │
         └─────────────────┼─────────────────┘
                           ▼

                  ┌─────────────────┐
                  │ Unified Graph   │
                  │ Builder         │
                  └────────┬────────┘
                           ▼

                  ┌─────────────────┐
                  │ Graph Database  │
                  └────────┬────────┘
                           ▼

                  ┌─────────────────┐
                  │ Visualization   │
                  │ Engine          │
                  └─────────────────┘
Core Principle

Never infer from documentation.

Everything comes from:

AST
Imports
Function calls
Route definitions
API handlers
Database queries
ORM models
Agent workflows
Tool registration
Execution traces

No LLM-generated architecture.

LLM only explains findings.

Layer 1 — Project Loader

Responsible for understanding project type.

Input:

Github Repo
Local Folder
Zip
Monorepo

Detect:

React
NextJS
Vue
Angular
Express
NestJS
FastAPI
Django
Spring
Go
Rust
Python
LangGraph
CrewAI
OpenAI Agents SDK
Custom Agent Systems

Output:

interface ProjectMetadata {
    type: ProjectType
    frameworks: Framework[]
    languages: Language[]
}
Layer 2 — AST Engine

Most important component.

Use:

Tree-sitter
Babel
Typescript Compiler API
Python AST
JavaParser
Go AST
Rust Syn

Output:

FileNode
ClassNode
FunctionNode
ComponentNode
RouteNode
ApiNode
DatabaseNode
AgentNode
ToolNode

Example:

<Button onClick={() => navigate("/profile")} />

becomes

{
  "type": "Navigation",
  "source": "HomePage",
  "target": "ProfilePage"
}
Layer 3 — Frontend Analyzer

Produces page graph.

Detect Pages

React:

pages/*
app/*
routes/*

NextJS:

app/
page.tsx
layout.tsx

Output:

HomePage
ProfilePage
DashboardPage
SettingsPage
Detect Navigation

Extract:

navigate()
router.push()
Link
Redirect
useNavigate

Build:

Home
 ├── Dashboard
 ├── Profile
 └── Settings
Detect Components
<Home>
 ├── Header
 ├── ProfileCard
 ├── StatsWidget
 └── Footer

Graph:

Page
 ├── Component
 ├── Component
 └── Component
Detect API Usage

Example:

await api.get("/users")

Creates:

ProfilePage
      │
      ▼
GET /users
Layer 4 — UI Snapshot Generator

For expanded page preview.

Not screenshots.

Build a lightweight render engine.

Options:

Playwright
Puppeteer
Chromium

Process:

Load page
Render
Capture DOM
Generate preview

Store:

{
  "page":"Dashboard",
  "thumbnail":"..."
}
Layer 5 — Backend Analyzer

Creates backend graph.

Detect Routes

Express:

router.get("/users")

Nest:

@Get("/users")

FastAPI:

@app.get("/users")

Output:

{
  "route":"/users",
  "method":"GET"
}
Build Call Chain

Example:

Route
  ↓
Controller
  ↓
Service
  ↓
Repository
  ↓
Database

Graph:

GET /users
      │
      ▼
UsersController
      │
      ▼
UsersService
      │
      ▼
UsersRepository
      │
      ▼
Postgres
Layer 6 — Database Analyzer

Supports:

Postgres
MySQL
MongoDB
SQLite
Redis
Supabase
Prisma
Drizzle
TypeORM
Mongoose

Extract:

Tables
Schemas
Relations
Indexes
Queries

Example:

Users
 ├── id
 ├── email
 └── profile_id

Profile
 └── user_id

Graph:

Users
   │
   ▼
Profile
Layer 7 — Implementation Status Engine

Key differentiator.

Every feature gets a completion score.

Example:

User Profile Feature

Checks:

UI Exists
ProfilePage
ProfileComponent
API Exists
GET /profile
PUT /profile
Service Exists
ProfileService
DB Exists
users table
profiles table

Score:

{
  "feature":"Profile",
  "score":92
}

Levels:

Mock
Partial
Functional
Production Ready

Example:

Frontend calls:

/users

But backend route absent:

Mock

Backend route exists:

Partial

Backend + DB:

Functional

Backend + DB + Auth + Validation:

Production Ready
Layer 8 — Agent/Tool Analyzer

For non-frontend systems.

Supports:

LangGraph
CrewAI
OpenAI Agents SDK
Autogen
Custom Agent Frameworks

Detect:

Agents
Tools
Workflows
State
Memory
LLM calls

Graph:

Planner
    │
    ▼
Research Agent
    │
    ▼
Tool
    │
    ▼
Database

For LangGraph:

graph.add_node()
graph.add_edge()

Directly convert into graph.

Layer 9 — Unified Graph Model

Everything becomes one graph.

Node
Edge
Metadata

Node Types:

Page
Component
Api
Controller
Service
Repository
Database
Table
Agent
Tool
Function
File
Feature

Edge Types:

Imports
Calls
Uses
Navigates
Queries
DependsOn
Contains
Triggers
Graph Storage

Use graph database.

Best option:

Neo4j

Node:

(Page)-[:USES]->(API)
(API)-[:CALLS]->(Service)
(Service)-[:QUERIES]->(DB)

Alternative:

Memgraph
ArangoDB
Visualization Layer

Frontend:

React
React Flow
ELK Layout
Dagre

Views:

1. Page Flow View
Home
 ├─ Dashboard
 ├─ Settings
 └─ Profile
2. Component View
Page
 └─ Components
3. API Flow View
Page
 → API
 → Service
 → DB
4. Feature View
Profile Feature
 ├─ UI
 ├─ API
 ├─ DB
 └─ Status
5. Agent View
Agent
 → Tool
 → LLM
 → DB
Real-Time Updates

Use file watchers.

chokidar
watchman

Pipeline:

File Change
      │
      ▼
AST Reparse
      ▼
Graph Diff
      ▼
Graph Update
      ▼
UI Update

No full rebuild.

Internal Services
analyzer-service
frontend-analyzer
backend-analyzer
database-analyzer
agent-analyzer
graph-builder
snapshot-service
status-engine
graph-api
ui
Recommended Tech Stack
Analysis
Tree-sitter
Typescript Compiler API
Python AST
Graph
Neo4j
Backend
NestJS
Queue
BullMQ
Redis
Visualization
React
React Flow
ELK
Runtime Rendering
Playwright
Search
OpenSearch
MVP Scope

Build only:

React/NextJS
Node/NestJS/Express
Prisma
Postgres

Features:

Page graph
Component graph
API graph
DB graph
Feature completion scoring
UI previews
Real-time updates

Skip:

Java
Go
Rust
Agents
Multi-language support

until the graph engine is stable. The graph model is the foundation; everything else becomes another analyzer that emits nodes and edges into the same graph schema.