# Show available recipes
default:
    @just --list

# Start the website at http://localhost:4321
dev:
    bun install --frozen-lockfile
    bun run dev
