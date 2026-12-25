import unittest
import tempfile
from pathlib import Path
from engine import build, generate, read, save, compare, quantiles

class Tests(unittest.TestCase):
    def test_format(self):
        with tempfile.TemporaryDirectory() as tmp:
            path=Path(tmp)/'example.lb'
            lib=build('build/a.so')
            data=generate(lib,1024,123)
            save(path,data)
            self.assertEqual(read(path),generate(lib,1024,123))
            for bad in (b'',b'LB01',b'LB01X',b'LB01'+bytes([9])*16):
                path.write_bytes(bad)
                with self.assertRaises(ValueError):
                    read(path)

    def test_quantiles(self):
        self.assertEqual(quantiles(range(1,1001)),[500,990,999])

    def test_decision(self):
        class Clock:
            def __init__(self,t,value=0):
                self.t,self.value=t,value
            def replay(self,data,n,buf,fault):
                buf[0]=self.t
                return self.value
        data=bytes(16)
        self.assertFalse(compare(Clock(100),Clock(125),data)['failed'])
        self.assertTrue(compare(Clock(100),Clock(126),data)['failed'])
        with self.assertRaises(ValueError):
            compare(Clock(100),Clock(100,1),data)
