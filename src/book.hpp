#pragma once
#include <cstdint>
#include <list>
#include <map>
#include <unordered_map>
#include <algorithm>

struct Message {
    uint32_t op, id, price, qty; // bid, ask, cancel, market buy, market sell
};
struct Order { uint32_t id, qty; };
using Queue = std::list<Order>;
struct Location { bool bid; uint32_t price; Queue::iterator it; };

class Book {
    std::map<uint32_t, Queue, std::greater<>> bids;
    std::map<uint32_t, Queue> asks;
    std::unordered_map<uint32_t, Location> live;
    uint64_t digest = 0;
    void mix(uint32_t v) { digest = (digest ^ v) * 1099511628211ULL; }

    template<class Levels>
    void rest(Levels& side, Message m) {
        auto& q = side[m.price];
        q.push_back({m.id,m.qty});
        live.emplace(m.id, Location{m.op==0,m.price,std::prev(q.end())});
    }
    template<class Levels>
    void take(Levels& side, Message& m) {
        while (m.qty && !side.empty()) {
            auto level = side.begin();
            auto p = level->first;
            if ((m.op==0 && p>m.price) || (m.op==1 && p<m.price)) break;
            auto& q = level->second;
            auto& o = q.front();
            auto fill = std::min(m.qty,o.qty);
            mix(o.id); mix(m.id); mix(p); mix(fill);
            m.qty -= fill;
            if (!(o.qty -= fill)) {
                live.erase(o.id);
                q.pop_front();
                if (q.empty()) side.erase(level);
            }
        }
    }
public:
    size_t size() const { return live.size(); }
    uint32_t remaining(uint32_t id) const {
        auto found = live.find(id);
        return found==live.end()?0:found->second.it->qty;
    }
    void apply(Message m) {
        if (m.op==2) {
            auto found = live.find(m.id);
            if (found==live.end()) return;
            auto [bid,p,it] = found->second;
            auto erase = [&](auto& levels) {
                auto& q = levels.at(p);
                q.erase(it);
                if (q.empty()) levels.erase(p);
            };
            if (bid) erase(bids); else erase(asks);
            live.erase(found);
            return;
        }
        if (!m.qty || m.op>4 || live.contains(m.id)) return;
        if (m.op==0 || m.op==3) take(asks,m); else take(bids,m);
        if (m.qty && m.op==0) rest(bids,m);
        if (m.qty && m.op==1) rest(asks,m);
    }
    uint64_t result() const {
        Book hash;
        hash.digest=digest;
        auto visit = [&](auto& levels) {
            for (auto& [price,q]:levels)
                for (auto o:q) { hash.mix(price); hash.mix(o.id); hash.mix(o.qty); }
        };
        visit(bids); hash.mix(0xffffffff); visit(asks);
        return hash.digest;
    }
};
