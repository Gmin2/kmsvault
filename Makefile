.PHONY: build run clean

build:
	go build -o bin/vault ./cmd/vault

run: build
	./bin/vault

clean:
	rm -rf bin/

setup: build
	./bin/vault setup

transfer: build
	./bin/vault transfer $(ARGS)

approve: build
	./bin/vault approve $(ARGS)
