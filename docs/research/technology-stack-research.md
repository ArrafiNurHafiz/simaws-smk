# SIMAWS-SMK Technology Stack Research

> Research date: 2026-06-10
> Context: AWS simulator platform for Indonesian SMK students

---

## 1. MinIO JavaScript SDK (`minio`)

**Package:** `minio` v8.0.7 (npm)
**GitHub:** https://github.com/minio/minio-js
**TypeScript:** Built-in types since v7.1.0 (no `@types/minio` needed)

### Client Initialization

```typescript
import * as Minio from 'minio'

const minioClient = new Minio.Client({
  endPoint: 'play.min.io',
  port: 9000,
  useSSL: true,
  accessKey: 'YOUR_ACCESS_KEY',
  secretKey: 'YOUR_SECRET_KEY',
  region: 'us-east-1',       // optional
  pathStyle: true,            // required for MinIO (not AWS S3)
})
```

### Create Bucket

```typescript
await minioClient.makeBucket('my-bucket', 'us-east-1')
console.log('Bucket created')

// With Object Locking
await minioClient.makeBucket('locked-bucket', 'us-east-1', {
  ObjectLocking: true,
})
```

### List Objects

```typescript
const objects: Minio.BucketItem[] = []
const stream = minioClient.listObjects('my-bucket', '', true)  // prefix='', recursive=true

stream.on('data', (obj) => objects.push(obj))
stream.on('end', () => {
  console.log(`Found ${objects.length} objects`)
  // each obj: { name, size, etag, versionId, lastModified, isDeleteMarker }
})
stream.on('error', (err) => console.error(err))
```

### Upload Stream

```typescript
import { createReadStream } from 'fs'
import { stat } from 'fs/promises'

const filePath = '/tmp/my-file.zip'
const fileStream = createReadStream(filePath)
const stats = await stat(filePath)

const result = await minioClient.putObject(
  'my-bucket',
  'path/in/bucket/my-file.zip',
  fileStream,
  stats.size,
  {
    'Content-Type': 'application/zip',
    'X-Amz-Meta-Author': 'student',
  }
)
console.log('etag:', result.etag, 'versionId:', result.versionId)
```

### Upload Buffer

```typescript
const buffer = Buffer.from('Hello, World!')
const result = await minioClient.putObject('my-bucket', 'hello.txt', buffer, {
  'Content-Type': 'text/plain',
})
```

### Get Object (Stream)

```typescript
const dataStream = await minioClient.getObject('my-bucket', 'hello.txt')
// dataStream is a Readable stream
dataStream.pipe(process.stdout) // or pipe to a file response
```

### Presigned URLs

```typescript
// GET (download) - expires in 24 hours
const presignedUrl = await minioClient.presignedGetObject(
  'my-bucket',
  'hello.txt',
  24 * 60 * 60
)
// => https://play.min.io:9000/my-bucket/hello.txt?X-Amz-Algorithm=...

// PUT (upload) - expires in 1 hour
const presignedPutUrl = await minioClient.presignedPutObject(
  'my-bucket',
  'uploaded-file.txt',
  60 * 60
)

// Generic presigned URL
const presignedUrlGeneric = await minioClient.presignedUrl(
  'GET',
  'my-bucket',
  'hello.txt',
  24 * 60 * 60
)
```

### Set Bucket Policy

```typescript
import * as Minio from 'minio'

// Policy for public read access
const policy = {
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Principal: { AWS: ['*'] },
      Action: ['s3:GetObject'],
      Resource: [`arn:aws:s3:::my-bucket/*`],
    },
  ],
}

await minioClient.setBucketPolicy('my-bucket', JSON.stringify(policy))
const retrievedPolicy = await minioClient.getBucketPolicy('my-bucket')
```

### Key Real-World Usage (from teable.io)

```typescript
// src: teable.io - apps/nestjs-backend/src/features/attachments/plugins/minio.ts
this.minioClient = new Minio.Client({
  endPoint: endPoint!,
  port: port!,
  useSSL: useSSL!,
  accessKey: accessKey!,
  secretKey: secretKey!,
  region: region,
})
```

---

## 2. LocalStack + AWS SDK v3

**Packages:**
- `@aws-sdk/client-lambda` ^3.x
- `@aws-sdk/client-sqs` ^3.x
- `@aws-sdk/client-cloudwatch-logs` ^3.x
- `@aws-sdk/client-s3` ^3.x
- `@aws-sdk/client-iam` ^3.x

**LocalStack endpoint:** `http://localhost:4566`
**S3 endpoint:** `http://s3.localhost.localstack.cloud:4566` (or `http://localhost:4566` with `forcePathStyle: true`)
**Credentials:** `accessKeyId: 'test'`, `secretAccessKey: 'test'`

### Lambda Client Setup & Invoke

```typescript
import {
  LambdaClient,
  CreateFunctionCommand,
  InvokeCommand,
  ListFunctionsCommand,
  DeleteFunctionCommand,
} from '@aws-sdk/client-lambda'

const lambdaClient = new LambdaClient({
  endpoint: 'http://localhost:4566',
  region: 'us-east-1',
  credentials: {
    accessKeyId: 'test',
    secretAccessKey: 'test',
  },
})

// Create Lambda function
const createResult = await lambdaClient.send(
  new CreateFunctionCommand({
    FunctionName: 'my-function',
    Runtime: 'nodejs18.x',
    Handler: 'index.handler',
    Role: 'arn:aws:iam::000000000000:role/lambda-role',
    Code: {
      ZipFile: Buffer.from(
        `exports.handler = async (event) => ({
          statusCode: 200,
          body: JSON.stringify({ message: "Hello from LocalStack!" })
        })`
      ),
    },
  })
)
console.log('Function ARN:', createResult.FunctionArn)

// Invoke Lambda
const invokeResult = await lambdaClient.send(
  new InvokeCommand({
    FunctionName: 'my-function',
    Payload: Buffer.from(JSON.stringify({ key: 'value' })),
    InvocationType: 'RequestResponse',
  })
)
const payload = JSON.parse(Buffer.from(invokeResult.Payload!).toString())
console.log('Invoke result:', payload)

// List all functions
const { Functions } = await lambdaClient.send(new ListFunctionsCommand({}))
```

### SQS Client Setup & Messaging

```typescript
import {
  SQSClient,
  CreateQueueCommand,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  GetQueueUrlCommand,
  ListQueuesCommand,
} from '@aws-sdk/client-sqs'

const sqsClient = new SQSClient({
  endpoint: 'http://localhost:4566',
  region: 'us-east-1',
  credentials: {
    accessKeyId: 'test',
    secretAccessKey: 'test',
  },
})

// Create queue
const { QueueUrl } = await sqsClient.send(
  new CreateQueueCommand({
    QueueName: 'my-queue',
    Attributes: {
      DelaySeconds: '0',
      VisibilityTimeout: '30',
    },
  })
)

// Send message
await sqsClient.send(
  new SendMessageCommand({
    QueueUrl,
    MessageBody: JSON.stringify({ action: 'create-instance', userId: '123' }),
    MessageAttributes: {
      ActionType: {
        DataType: 'String',
        StringValue: 'ec2',
      },
    },
  })
)

// Receive messages
const { Messages } = await sqsClient.send(
  new ReceiveMessageCommand({
    QueueUrl,
    MaxNumberOfMessages: 10,
    WaitTimeSeconds: 20, // long polling
    MessageAttributeNames: ['All'],
  })
)

if (Messages) {
  for (const msg of Messages) {
    console.log('Received:', msg.Body)

    // Delete after processing
    await sqsClient.send(
      new DeleteMessageCommand({
        QueueUrl,
        ReceiptHandle: msg.ReceiptHandle,
      })
    )
  }
}
```

### CloudWatch Logs

```typescript
import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
  PutLogEventsCommand,
  GetLogEventsCommand,
  DescribeLogStreamsCommand,
} from '@aws-sdk/client-cloudwatch-logs'

const cwClient = new CloudWatchLogsClient({
  endpoint: 'http://localhost:4566',
  region: 'us-east-1',
  credentials: {
    accessKeyId: 'test',
    secretAccessKey: 'test',
  },
})

// Create log group
await cwClient.send(
  new CreateLogGroupCommand({
    logGroupName: '/aws/lambda/my-function',
  })
)

// Create log stream
await cwClient.send(
  new CreateLogStreamCommand({
    logGroupName: '/aws/lambda/my-function',
    logStreamName: '2026/06/10/[$LATEST]abc123',
  })
)

// Put log events
await cwClient.send(
  new PutLogEventsCommand({
    logGroupName: '/aws/lambda/my-function',
    logStreamName: '2026/06/10/[$LATEST]abc123',
    logEvents: [
      {
        timestamp: Date.now(),
        message: 'INFO: Function started',
      },
      {
        timestamp: Date.now(),
        message: 'INFO: Function completed',
      },
    ],
  })
)
```

### S3 Client (with forcePathStyle)

```typescript
import { S3Client, CreateBucketCommand, PutObjectCommand, ListBucketsCommand } from '@aws-sdk/client-s3'

const s3Client = new S3Client({
  endpoint: 'http://s3.localhost.localstack.cloud:4566',
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: 'test',
    secretAccessKey: 'test',
  },
})

await s3Client.send(new CreateBucketCommand({ Bucket: 'my-bucket' }))
```

---

## 3. xterm.js + Socket.io WebSocket Terminal

**Packages:**
- `@xterm/xterm` ^5.5.0 (or ^6.x)
- `@xterm/addon-fit` ^0.x
- `@xterm/addon-webgl` ^0.x (for GPU rendering)
- `@xterm/addon-clipboard` ^0.x (for clipboard operations)
- `socket.io` ^4.x (server)
- `socket.io-client` ^4.x (client)
- `dockerode` ^4.x
- `docker-compose` or Docker Engine API for container management

### Frontend: xterm.js + Socket.io Client

```typescript
// components/Terminal.tsx
'use client'

import { useEffect, useRef } from 'react'
import { Terminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import { io, Socket } from 'socket.io-client'
import '@xterm/xterm/css/xterm.css'

export default function WebTerminal({ containerId }: { containerId: string }) {
  const terminalRef = useRef<HTMLDivElement>(null)
  const socketRef = useRef<Socket | null>(null)
  const terminalInstanceRef = useRef<Terminal | null>(null)

  useEffect(() => {
    const term = new Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontSize: 14,
      fontFamily: 'Menlo, Monaco, "Courier New", monospace',
      allowTransparency: true,
      theme: {
        background: '#1a1b26',
        foreground: '#a9b1d6',
        cursor: '#c0caf5',
        black: '#1d202f',
        red: '#f7768e',
        green: '#9ece6a',
        yellow: '#e0af68',
        blue: '#7aa2f7',
        magenta: '#bb9af7',
        cyan: '#7dcfff',
        white: '#a9b1d6',
      },
    })

    const fitAddon = new FitAddon()
    term.loadAddon(fitAddon)

    const socket = io({
      path: '/api/terminal',
      query: { containerId },
    })

    socket.on('connect', () => {
      term.open(terminalRef.current!)
      fitAddon.fit()

      // Paste blocking: capture paste event on the textarea
      term.element?.querySelector('textarea')?.addEventListener('paste', (e) => {
        e.preventDefault()
        const text = e.clipboardData?.getData('text/plain')
        if (text) {
          socket.emit('input', text)
        }
      })
    })

    // PTY data from server -> terminal
    socket.on('data', (data: string) => {
      term.write(data)
    })

    // Terminal input -> socket -> server -> PTY
    term.onData((data) => {
      socket.emit('input', data)
    })

    // Resize handling
    const observer = new ResizeObserver(() => {
      fitAddon.fit()
      socket.emit('resize', {
        cols: term.cols,
        rows: term.rows,
      })
    })
    observer.observe(terminalRef.current!)

    terminalInstanceRef.current = term
    socketRef.current = socket

    return () => {
      observer.disconnect()
      term.dispose()
      socket.close()
    }
  }, [containerId])

  return <div ref={terminalRef} className="w-full h-full" />
}
```

### Server: Socket.io + Docker Exec Backend

```typescript
// server/terminal-handler.ts
import { Server as SocketIOServer, Socket } from 'socket.io'
import Docker from 'dockerode'
import { PassThrough } from 'stream'

const docker = new Docker({ socketPath: '/var/run/docker.sock' })

export function setupTerminalHandlers(io: SocketIOServer) {
  io.on('connection', (socket: Socket) => {
    const containerId = socket.handshake.query.containerId as string

    if (!containerId) {
      socket.disconnect()
      return
    }

    const container = docker.getContainer(containerId)
    let exec: Docker.Exec | null = null
    let execStream: NodeJS.ReadWriteStream | null = null

    async function createExec() {
      const execInstance = await container.exec({
        Cmd: ['/bin/bash'],
        AttachStdin: true,
        AttachStdout: true,
        AttachStderr: true,
        Tty: true,
        Env: ['TERM=xterm-256color'],
      })

      const stream = await execInstance.start({
        hijack: true,
        stdin: true,
      })

      exec = execInstance
      execStream = stream

      // Container stdout/stderr -> socket
      stream.on('data', (chunk: Buffer) => {
        socket.emit('data', chunk.toString('utf-8'))
      })

      stream.on('end', () => {
        socket.emit('data', '\r\n\x1b[31m[Session ended]\x1b[0m\r\n')
      })
    }

    createExec()

    // Socket input -> container stdin
    socket.on('input', (data: string) => {
      if (execStream && !execStream.destroyed) {
        execStream.write(data)
      }
    })

    // Resize PTY
    socket.on('resize', async ({ cols, rows }: { cols: number; rows: number }) => {
      if (exec) {
        try {
          await exec.resize({ w: cols, h: rows })
        } catch (err) {
          console.error('Resize failed:', err)
        }
      }
    })

    socket.on('disconnect', () => {
      if (execStream && !execStream.destroyed) {
        execStream.end()
      }
    })
  })
}
```

**References:**
- https://github.com/xtermjs/xterm.js
- https://github.com/mkjiau/xtermjs-dockerode-expressjs-socket (reference implementation)
- https://github.com/vercel/hyper (production xterm.js usage)

---

## 4. Docker Engine API (dockerode)

**Package:** `dockerode` ^4.x
**GitHub:** https://github.com/apocas/dockerode
**Docs:** https://github.com/apocas/dockerode/blob/master/README.md

### Create Container with Resource Limits

```typescript
import Docker from 'dockerode'

const docker = new Docker({ socketPath: '/var/run/docker.sock' })

const container = await docker.createContainer({
  Image: 'ubuntu:22.04',
  name: 'sandbox-instance',
  Tty: true,
  OpenStdin: true,
  StdinOnce: false,
  AttachStdin: true,
  AttachStdout: true,
  AttachStderr: true,
  Env: ['TERM=xterm-256color', 'DEBIAN_FRONTEND=noninteractive'],
  WorkingDir: '/home',
  User: '1000:1000',
  Cmd: ['/bin/bash'],
  ExposedPorts: {},
  HostConfig: {
    // Memory limits
    Memory: 512 * 1024 * 1024,        // 512 MB hard limit
    MemorySwap: 512 * 1024 * 1024,     // same as Memory (no swap)
    MemoryReservation: 256 * 1024 * 1024, // 256 MB soft limit
    MemorySwappiness: 0,

    // CPU limits
    NanoCpus: 1_000_000_000,           // 1 CPU (1e9 nanocores = 1 core)
    CpuShares: 512,                    // relative weight (default 1024)
    CpuPeriod: 100000,                 // 100ms
    CpuQuota: 50000,                   // 50% of 1 CPU

    // Process limits
    PidsLimit: 100,                     // max 100 processes

    // Network: disabled
    NetworkMode: 'none',

    // Security
    ReadonlyRootfs: true,
    CapDrop: ['ALL'],
    SecurityOpt: ['no-new-privileges:true'],

    // Storage
    ReadonlyPaths: ['/proc', '/sys'],
    TemporaryFileSystemOptions: { size: '100M' },

    // Disk
    BlkioWeight: 500,
  },
})

await container.start()
console.log('Container started:', container.id)
```

### Exec into Running Container (with Terminal)

```typescript
const container = docker.getContainer('container-id')

// Create exec
const exec = await container.exec({
  Cmd: ['/bin/bash'],
  AttachStdin: true,
  AttachStdout: true,
  AttachStderr: true,
  Tty: true,
  Env: ['TERM=xterm-256color'],
})

// Start exec with terminal support
const stream = await exec.start({
  hijack: true,   // upgrade connection for bi-directional stream
  stdin: true,    // attach stdin
})

// Stream container output to stdout
stream.pipe(process.stdout)

// Pipe stdin to container
process.stdin.pipe(stream)

// Resize PTY
await exec.resize({ w: 120, h: 40 })
```

### Get Container Stats

```typescript
const container = docker.getContainer('container-id')

// One-shot stats
const stats = await container.stats({ stream: false })
console.log('CPU:', stats.cpu_stats.cpu_usage.total_usage)
console.log('Memory:', stats.memory_stats.usage / 1024 / 1024, 'MB')
console.log('Network:', stats.networks)
console.log('PIDs:', stats.pids_stats.current)

// Streaming stats
const statsStream = await container.stats({ stream: true })
statsStream.on('data', (chunk: Buffer) => {
  const data = JSON.parse(chunk.toString())
  const cpuPercent = calculateCPUPercent(data)
  const memMB = data.memory_stats.usage / 1024 / 1024
  console.log(`CPU: ${cpuPercent.toFixed(1)}% | Memory: ${memMB.toFixed(0)}MB`)
})

function calculateCPUPercent(stats: any): number {
  const cpuDelta = stats.cpu_stats.cpu_usage.total_usage -
                   stats.precpu_stats.cpu_usage.total_usage
  const systemDelta = stats.cpu_stats.system_cpu_usage -
                      stats.precpu_stats.system_cpu_usage
  if (systemDelta <= 0 || cpuDelta <= 0) return 0
  return (cpuDelta / systemDelta) * stats.cpu_stats.online_cpus * 100
}
```

### Container Lifecycle

```typescript
const container = docker.getContainer('container-id')

// Inspect
const info = await container.inspect()
console.log('Status:', info.State.Status)
console.log('IP:', info.NetworkSettings.IPAddress)

// Stop (with timeout)
await container.stop({ t: 10 })

// Remove
await container.remove({ force: true, v: true })

// Kill
await container.kill({ signal: 'SIGKILL' })

// Pause / Unpause
await container.pause()
await container.unpause()

// Wait for exit
const exitCode = await container.wait()
console.log('Exit code:', exitCode.StatusCode)
```

### List Containers

```typescript
const containers = await docker.listContainers({
  all: true, // include stopped containers
  filters: {
    status: ['running'],
    name: ['sandbox-'],
  },
})

for (const c of containers) {
  console.log(c.Id.slice(0, 12), c.Image, c.State, c.Status)
}
```

### Pull Image

```typescript
await docker.pull('ubuntu:22.04')
// or stream progress
const pullStream = await docker.pull('ubuntu:22.04')
await new Promise<void>((resolve, reject) => {
  docker.modem.followProgress(pullStream, (err) => {
    if (err) reject(err)
    else resolve()
  })
})
```

---

## 5. Next.js 14 App Router + shadcn/ui + Zustand

**Packages:**
- `next` ^14.2.x
- `react` ^18.x, `react-dom` ^18.x
- `zustand` ^5.x
- `@radix-ui/*` (shadcn dependencies)

### shadcn/ui Setup

```bash
# Create Next.js project
npx create-next-app@latest simaws-smk --typescript --tailwind --app --src-dir

# Initialize shadcn/ui
npx shadcn@latest init

# Add components as needed
npx shadcn@latest add button
npx shadcn@latest add card
npx shadcn@latest add dialog
npx shadcn@latest add tabs
npx shadcn@latest add input
npx shadcn@latest add select
npx shadcn@latest add table
npx shadcn@latest add toast
npx shadcn@latest add skeleton
```

### App Router Layout Pattern

```typescript
// src/app/layout.tsx
import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'SIMAWS-SMK',
  description: 'AWS Simulator for SMK Students',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  )
}
```

### Server vs Client Component Pattern

```typescript
// src/app/dashboard/page.tsx  (Server Component - default)
import { DashboardClient } from './dashboard-client'
import { getServerSession } from '@/lib/auth'

export default async function DashboardPage() {
  const session = await getServerSession()
  const instances = await fetchUserInstances(session.userId)

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Dashboard</h1>
      {/* Pass data as props to client component */}
      <DashboardClient instances={instances} />
    </div>
  )
}

// src/app/dashboard/dashboard-client.tsx
'use client'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useInstanceStore } from '@/stores/instance-store'
import { useEffect } from 'react'

interface Instance {
  id: string
  name: string
  status: string
}

export function DashboardClient({ instances: initial }: { instances: Instance[] }) {
  const { instances, setInstances } = useInstanceStore()

  useEffect(() => {
    setInstances(initial)
  }, [initial, setInstances])

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {instances.map((instance) => (
        <Card key={instance.id} className="p-4">
          <h3>{instance.name}</h3>
          <p className="text-sm text-muted-foreground">{instance.status}</p>
          <Button className="mt-2" size="sm">
            Connect
          </Button>
        </Card>
      ))}
    </div>
  )
}
```

### Zustand Store Pattern (Next.js Compatible)

```typescript
// src/stores/instance-store.ts
import { create } from 'zustand'

interface Instance {
  id: string
  name: string
  status: 'running' | 'stopped' | 'pending'
  type: string
}

interface InstanceState {
  instances: Instance[]
  selectedInstance: Instance | null
  isLoading: boolean
  setInstances: (instances: Instance[]) => void
  selectInstance: (instance: Instance | null) => void
  addInstance: (instance: Instance) => void
  removeInstance: (id: string) => void
  updateStatus: (id: string, status: Instance['status']) => void
  setLoading: (loading: boolean) => void
}

export const useInstanceStore = create<InstanceState>((set) => ({
  instances: [],
  selectedInstance: null,
  isLoading: false,

  setInstances: (instances) => set({ instances }),
  selectInstance: (instance) => set({ selectedInstance: instance }),
  addInstance: (instance) =>
    set((state) => ({ instances: [...state.instances, instance] })),
  removeInstance: (id) =>
    set((state) => ({
      instances: state.instances.filter((i) => i.id !== id),
    })),
  updateStatus: (id, status) =>
    set((state) => ({
      instances: state.instances.map((i) =>
        i.id === id ? { ...i, status } : i
      ),
    })),
  setLoading: (isLoading) => set({ isLoading }),
}))
```

### Zustand with SSR (Next.js App Router Pattern)

For the App Router, Zustand stores must be client-only. The official Zustand docs recommend this pattern:

```typescript
// src/stores/counter-store.ts
import { create } from 'zustand'

interface CounterState {
  count: number
  increment: () => void
  decrement: () => void
}

export const createCounterStore = () =>
  create<CounterState>((set) => ({
    count: 0,
    increment: () => set((state) => ({ count: state.count + 1 })),
    decrement: () => set((state) => ({ count: state.count - 1 })),
  }))

// src/providers/counter-store-provider.tsx
'use client'

import { type ReactNode, createContext, useRef, useContext } from 'react'
import { useStore } from 'zustand'

export type CounterStore = ReturnType<typeof createCounterStore>

const CounterStoreContext = createContext<CounterStore | null>(null)

export function CounterStoreProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<CounterStore>()
  if (!storeRef.current) {
    storeRef.current = createCounterStore()
  }
  return (
    <CounterStoreContext.Provider value={storeRef.current}>
      {children}
    </CounterStoreContext.Provider>
  )
}

export function useCounterStore<T>(selector: (state: CounterState) => T): T {
  const store = useContext(CounterStoreProvider)
  if (!store) throw new Error('Missing CounterStoreProvider')
  return useStore(store, selector)
}
```

**References:**
- https://ui.shadcn.com/docs/installation/next
- https://zustand.docs.pmnd.rs/learn/guides/nextjs
- https://github.com/redpangilinan/next-entree (starter template)

---

## 6. Monaco Editor in Next.js

**Packages:**
- `@monaco-editor/react` ^4.6.x (React wrapper)
- `monaco-editor` (peer dependency for TypeScript types)

### Dynamic Import (No SSR) - Standard Pattern

```typescript
// src/components/code-editor.tsx
'use client'

import dynamic from 'next/dynamic'
import { Skeleton } from '@/components/ui/skeleton'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => <Skeleton className="h-[400px] w-full" />,
})

interface CodeEditorProps {
  value: string
  onChange?: (value: string | undefined) => void
  language?: string
  height?: string | number
  theme?: string
  readOnly?: boolean
}

export function CodeEditor({
  value,
  onChange,
  language = 'javascript',
  height = 400,
  theme = 'vs-dark',
  readOnly = false,
}: CodeEditorProps) {
  function handleEditorChange(value: string | undefined) {
    onChange?.(value)
  }

  function handleEditorDidMount(editor: any, monaco: any) {
    // Access editor instance for commands, actions, etc.
    editor.addAction({
      id: 'run-code',
      label: 'Run Code',
      keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
      run: () => {
        const code = editor.getValue()
        onChange?.(code)
        // Trigger execution
      },
    })
  }

  return (
    <MonacoEditor
      height={height}
      language={language}
      theme={theme}
      value={value}
      onChange={handleEditorChange}
      onMount={handleEditorDidMount}
      options={{
        minimap: { enabled: false },
        fontSize: 14,
        lineNumbers: 'on',
        roundedSelection: false,
        scrollBeyondLastLine: false,
        readOnly,
        cursorBlinking: 'smooth',
        automaticLayout: true,
        wordWrap: 'on',
        padding: { top: 8 },
        suggestOnTriggerCharacters: true,
        formatOnPaste: true,
      }}
    />
  )
}
```

### Using useMonaco Hook

```typescript
// src/components/editor-with-hooks.tsx
'use client'

import { useRef, useEffect } from 'react'
import dynamic from 'next/dynamic'
import { useMonaco } from '@monaco-editor/react'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false })

export function EditorWithHooks() {
  const monaco = useMonaco()
  const editorRef = useRef<any>(null)

  useEffect(() => {
    if (monaco) {
      // Define custom theme
      monaco.editor.defineTheme('simaws-dark', {
        base: 'vs-dark',
        inherit: true,
        rules: [
          { token: 'keyword', foreground: 'c586c0' },
          { token: 'string', foreground: 'ce9178' },
          { token: 'number', foreground: 'b5cea8' },
          { token: 'comment', foreground: '6a9955', fontStyle: 'italic' },
        ],
        colors: {
          'editor.background': '#1e1e2e',
          'editor.foreground': '#cdd6f4',
        },
      })

      // Add custom language
      monaco.languages.register({ id: 'awslang' })
      monaco.languages.setMonarchTokensProvider('awslang', {
        tokenizer: {
          root: [
            [/\b(create|delete|describe|list|get|put)\b/, 'keyword'],
            [/\b(bucket|instance|function|queue|table)\b/, 'type'],
            [/"[^"]*"/, 'string'],
            [/\b\d+\b/, 'number'],
          ],
        },
      })
    }
  }, [monaco])

  function handleMount(editor: any) {
    editorRef.current = editor
  }

  function handleValueChange(value: string | undefined) {
    console.log(value)
  }

  // Get current value
  function getEditorValue(): string | undefined {
    return editorRef.current?.getValue()
  }

  // Set value
  function setEditorValue(value: string) {
    editorRef.current?.setValue(value)
  }

  return (
    <MonacoEditor
      height="500px"
      language="javascript"
      theme="simaws-dark"
      defaultValue="// Start coding..."
      onChange={handleValueChange}
      onMount={handleMount}
    />
  )
}
```

### Multiple Languages Setup

```typescript
// src/components/multi-language-editor.tsx
'use client'

import dynamic from 'next/dynamic'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false })

const LANGUAGE_EXAMPLES: Record<string, string> = {
  javascript: '// JavaScript\nconsole.log("Hello World")',
  python: '# Python\nprint("Hello World")',
  typescript: '// TypeScript\nconst msg: string = "Hello World"',
  json: '{\n  "key": "value"\n}',
  yaml: 'key: value\nname: SIMAWS-SMK',
  dockerfile: 'FROM ubuntu:22.04\nCMD ["bash"]',
}

interface LanguageSelectorProps {
  onLanguageChange: (language: string) => void
}

export function MultiLanguageEditor({ onLanguageChange }: LanguageSelectorProps) {
  return (
    <div className="space-y-4">
      {/* Language selector */}
      <select
        className="px-3 py-2 border rounded"
        onChange={(e) => onLanguageChange(e.target.value)}
      >
        {Object.keys(LANGUAGE_EXAMPLES).map((lang) => (
          <option key={lang} value={lang}>
            {lang.toUpperCase()}
          </option>
        ))}
      </select>

      <MonacoEditor
        height="400px"
        language="javascript"
        options={{
          minimap: { enabled: false },
          automaticLayout: true,
          scrollBeyondLastLine: false,
        }}
      />
    </div>
  )
}
```

### Key Configuration Details

1. **Must** use `next/dynamic` with `{ ssr: false }` — Monaco requires `window` and `document`
2. **Must** mark the parent component `'use client'`
3. `@monaco-editor/react` handles web worker setup automatically (no webpack plugin needed)
4. Theme can be set via prop or `monaco.editor.defineTheme()`
5. `automaticLayout: true` makes the editor resize with its container
6. Use `onMount` callback to access the raw editor and monaco instances

**References:**
- https://github.com/suren-atoyan/monaco-react
- https://deno.com/blog/monaco-nextjs (Deno blog - Monaco + Next.js tutorial)
- https://github.com/denoland/monaco-nextjs-demo (full demo source)

---

## Summary: Recommended Package Versions

| Technology | Package | Version |
|---|---|---|
| MinIO SDK | `minio` | ^8.0.7 |
| AWS SDK v3 Lambda | `@aws-sdk/client-lambda` | ^3.x |
| AWS SDK v3 SQS | `@aws-sdk/client-sqs` | ^3.x |
| AWS SDK v3 CloudWatch Logs | `@aws-sdk/client-cloudwatch-logs` | ^3.x |
| xterm.js | `@xterm/xterm` | ^5.5.0 or ^6.0.0 |
| xterm.js Fit Addon | `@xterm/addon-fit` | ^0.x |
| xterm.js WebGL Addon | `@xterm/addon-webgl` | ^0.x |
| xterm.js Clipboard Addon | `@xterm/addon-clipboard` | ^0.x |
| Socket.io (server) | `socket.io` | ^4.x |
| Socket.io (client) | `socket.io-client` | ^4.x |
| Docker API | `dockerode` | ^4.x |
| Next.js | `next` | ^14.2.x |
| Monaco Editor React | `@monaco-editor/react` | ^4.6.x |
| State Management | `zustand` | ^5.x |
| UI Components | `shadcn/ui` | latest (via npx) |
