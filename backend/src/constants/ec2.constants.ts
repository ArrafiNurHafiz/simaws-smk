export const AMI_MAP: Record<string, { image: string; user: string }> = {
  'ubuntu-22.04': { image: 'ubuntu:22.04', user: 'ubuntu' },
  'amazon-linux-2': { image: 'amazonlinux:2', user: 'ec2-user' },
  'alpine': { image: 'alpine:latest', user: 'root' },
};

export const INSTANCE_TYPES: Record<string, { cpu: number; memory: number }> = {
  't2.micro': { cpu: 0.25, memory: 128 },
  't2.small': { cpu: 0.5, memory: 256 },
  't2.medium': { cpu: 1, memory: 512 },
};
