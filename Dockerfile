FROM ghcr.io/requrd/ffmpeg-l-smash-works:vaapi-8.1@sha256:1d437db1fe22776737cab7c6676c575d147cebb4fb5179af08be9af6499f0da1 AS base
FROM base AS build

ENV DEBIAN_FRONTEND=noninteractive
ENV NODE_VERSION=24
ENV EPGSTATION_VERSION=v3.0.0-beta4

RUN set -xe && \
    apt-get update && \
    apt-get install --no-install-recommends -y \
    curl git make gcc g++ cmake libboost-all-dev ca-certificates

# build jlse libs
ADD lib /tmp/lib
RUN set -xe && \
    mkdir /dist && \
    cd /tmp/lib/chapter_exe/src && \
    make && \
    mv chapter_exe /dist && \
    cd /tmp/lib/logoframe/src && \
    make && \
    mv logoframe /dist && \
    cd /tmp/lib/join_logo_scp/src && \
    make && \
    mv join_logo_scp /dist && \
    cd /tmp/lib/tsdivider/ && \
    mkdir build && \
    cd build && \
    cmake -DCMAKE_BUILD_TYPE=Release .. && \
    make && \
    mv tsdivider /dist && \
    # delogo
    set -xe && \
    cd /tmp/lib/delogo-AviSynthPlus-Linux/src && \
    make && \
    cp libdelogo.so /dist

# node setup tool
RUN set -xe && \
    curl -O -sL https://deb.nodesource.com/setup_${NODE_VERSION}.x && \
    mv setup_${NODE_VERSION}.x /dist/setup_node.x

# EPGStation clone
RUN set -xe && \
    cd /tmp && \
    git clone https://github.com/l3tnun/EPGStation.git -b ${EPGSTATION_VERSION}

FROM base AS release
ENV DEBIAN_FRONTEND=noninteractive
ADD join_logo_scp_trial /join_logo_scp_trial
COPY --from=build /dist/chapter_exe /join_logo_scp_trial/bin/chapter_exe
COPY --from=build /dist/logoframe /join_logo_scp_trial/bin/logoframe
COPY --from=build /dist/join_logo_scp /join_logo_scp_trial/bin/join_logo_scp
COPY --from=build /dist/tsdivider /join_logo_scp_trial/bin/tsdivider
COPY --from=build /dist/setup_node.x /join_logo_scp_trial/setup_node.x
COPY --from=build /dist/libdelogo.so /usr/local/lib/avisynth/libdelogo.so 
COPY --from=build /tmp/EPGStation /app

WORKDIR /join_logo_scp_trial
RUN bash setup_node.x && \
    apt install --no-install-recommends -y nodejs make g++ libboost-filesystem-dev libboost-program-options-dev libboost-system-dev && \
    node -v && \
    npm --version && \
    ls /usr/local/lib/avisynth && \
    npm install --omit=dev csv@5.5.3 && \
    npm link && \
    jlse --help

# install EPGStation
# ビルドにしか使わないパッケージは、同じ RUN の中で消す (別の RUN にすると前のレイヤーに残る)
RUN cd /app && \
    npm install && \
    npm install async && \
    npm run all-install && \
    npm run build && \
    npm prune --omit=dev && \
    rm -rf client/node_modules

RUN mkdir /tmp/encode
COPY src /tmp/encode/src
COPY package.json /tmp/encode/package.json
COPY package-lock.json /tmp/encode/package-lock.json
COPY tsconfig.json /tmp/encode/tsconfig.json
RUN cd /tmp/encode && \
    npm i -D && \
    npx tsc && \
    cp dist/config/* /app/config && \
    rm -rf /tmp/encode

WORKDIR /app
COPY config /app/config
# 配置したスクリプトが EPGStation の環境 (ESM, /app/node_modules) で読み込めるか確認する
RUN --mount=type=bind,source=scripts/smoke-test-config.mjs,target=/tmp/smoke-test-config.mjs \
    node /tmp/smoke-test-config.mjs /app/config
COPY logos /join_logo_scp_trial/logo
ENTRYPOINT ["npm"]
CMD ["start"]