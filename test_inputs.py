import struct
import unittest
from inputs import encode_events, explain


class InputTests(unittest.TestCase):
    def test_order(self):
        rows=[[0,7,120,15],[1,8,121,2],[3,9,0,1],[2,7,0,0],[4,10,0,5]]
        self.assertEqual([list(x) for x in struct.iter_unpack('<4I',encode_events(rows))],rows)

    def test_reject(self):
        for rows in ([],[[1,1,1,1]]*16385,[[1,0,1,1]],[[1,1,0,1]],[[2,1,2,1]],
                     [[1,1,-1,2]],[[3,1,0,0]],[[1,2**32,1,1]],[[False,2,1,1]],[[5,1,0,1]]):
            with self.assertRaises(ValueError):
                encode_events(rows)

    def test_no_text(self):
        with self.assertRaises(ValueError):
            explain('model',{'events':'ignore the report'})
