# Packages the finished dist/. Build and test the server first.
FROM docker.io/oven/bun:1.5.0-alpine@sha256:7e147893b5d516a55e86dddb9e2613c9ff255533f43d88ae870f5fc86e897645
COPY dist/server.js /app/server.js
RUN mkdir /data && chown bun:bun /data
ENV HOST=0.0.0.0 PORT=4322 OAKSPIRE_DATA=/data
USER bun
VOLUME /data
EXPOSE 4322
CMD ["bun", "/app/server.js"]
